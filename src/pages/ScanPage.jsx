import { useState, useRef } from 'react'
import toast from 'react-hot-toast'
import dayjs from 'dayjs'
import { scanBoardImage, fileToBase64, getWeekStart } from '../lib/gemini'
import { pb } from '../lib/pb'
import { useCustomers, useCreateTransactions, useCreateScanLog } from '../hooks/useData'

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const PHASE = { UPLOAD: 'upload', LOADING: 'loading', CONFIRM: 'confirm', DONE: 'done' }

export default function ScanPage() {
  const [phase, setPhase] = useState(PHASE.UPLOAD)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [aiRows, setAiRows] = useState([]) // [{ customer_name, entries: [{day, amount, confident}] }]
  const [weekStart, setWeekStart] = useState(getWeekStart())
  const [scanLogId, setScanLogId] = useState(null)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef()

  const { data: customers = [] } = useCustomers()
  const createTxns = useCreateTransactions()
  const createScanLog = useCreateScanLog()

  // ── Xử lý file ──────────────────────────────────────────────
  async function handleFile(file) {
    if (!file) return
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    await runScan(file)
  }

  async function runScan(file) {
    setPhase(PHASE.LOADING)
    try {
      const b64 = await fileToBase64(file)
      // Lấy danh sách customers hiện có để AI tránh tạo trùng
      const existingCustomers = await pb.collection('customers').getFullList({ sort: 'name' })
      const result = await scanBoardImage(b64, file.type, existingCustomers)
      setAiRows(result.rows || [])
      setPhase(PHASE.CONFIRM)
      if (result.note) toast(result.note, { icon: '⚠️' })
    } catch (e) {
      toast.error(e.message)
      setPhase(PHASE.UPLOAD)
    }
  }

  // ── Chỉnh sửa kết quả AI ────────────────────────────────────
  function updateEntry(rowIdx, entryIdx, field, value) {
    setAiRows((prev) => {
      const next = structuredClone(prev)
      next[rowIdx].entries[entryIdx][field] = field === 'amount' ? Number(value) : value
      return next
    })
  }

  function deleteEntry(rowIdx, entryIdx) {
    setAiRows((prev) => {
      const next = structuredClone(prev)
      next[rowIdx].entries.splice(entryIdx, 1)
      return next
    })
  }

  function addEntry(rowIdx) {
    setAiRows((prev) => {
      const next = structuredClone(prev)
      next[rowIdx].entries.push({ day: 'T2', amount: 0, confident: true })
      return next
    })
  }

  function addRow() {
    setAiRows((prev) => [...prev, { customer_name: '', entries: [{ day: 'T2', amount: 0, confident: true }] }])
  }

  function updateRowName(rowIdx, name) {
    setAiRows((prev) => {
      const next = structuredClone(prev)
      next[rowIdx].customer_name = name
      return next
    })
  }

  // ── Lưu ─────────────────────────────────────────────────────
  async function handleSave() {
    const toastId = toast.loading('Đang lưu...')
    try {
      // 1. Tìm hoặc tạo customer records
      const transactions = []

      // Query thẳng PocketBase để tránh cache chưa load
      const existingCustomers = await pb.collection('customers').getFullList({ sort: 'name' })

      for (const row of aiRows) {
        if (!row.customer_name || row.customer_name === '???') continue

        // Tìm customer theo tên (case-insensitive)
        let customer = existingCustomers.find(
          (c) => c.name.toLowerCase() === row.customer_name.toLowerCase()
        )
        if (!customer) {
          customer = await pb.collection('customers').create({ name: row.customer_name })
          existingCustomers.push(customer) // tránh tạo trùng nếu scan nhiều row cùng tên
        }

        for (const entry of row.entries) {
          if (!entry.amount || entry.amount <= 0) continue
          transactions.push({
            customer: customer.id,
            amount: entry.amount,
            day_of_week: entry.day,
            week_start: weekStart
          })
        }
      }

      if (transactions.length === 0) {
        toast.error('Không có giao dịch hợp lệ nào', { id: toastId })
        return
      }

      await createTxns.mutateAsync(transactions)
      toast.success(`Đã lưu ${transactions.length} giao dịch`, { id: toastId })
      setPhase(PHASE.DONE)
    } catch (e) {
      toast.error('Lỗi khi lưu: ' + e.message, { id: toastId })
    }
  }

  function reset() {
    setPhase(PHASE.UPLOAD)
    setImageFile(null)
    setImagePreview(null)
    setAiRows([])
    setWeekStart(getWeekStart())
  }

  // ── Step bar ─────────────────────────────────────────────────
  const steps = [
    { label: 'Chụp', done: phase !== PHASE.UPLOAD, active: phase === PHASE.UPLOAD },
    { label: 'AI đọc', done: phase === PHASE.CONFIRM || phase === PHASE.DONE, active: phase === PHASE.LOADING },
    { label: 'Xác nhận', done: phase === PHASE.DONE, active: phase === PHASE.CONFIRM },
    { label: 'Lưu', done: phase === PHASE.DONE, active: false }
  ]

  const weekLabel = (() => {
    const s = dayjs(weekStart)
    const e = s.add(6, 'day')
    return `${s.format('DD/MM')} – ${e.format('DD/MM/YYYY')}`
  })()

  // ── Render ───────────────────────────────────────────────────
  return (
    <div>
      {/* Header */}
      <div style={{ paddingTop: 8, marginBottom: 4 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1a1a18' }}>Chụp bảng tuần</h1>
        <p style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 2 }}>{weekLabel}</p>
      </div>

      {/* Step bar */}
      <div className="step-bar">
        {steps.map((s, i) => (
          <>
            <div key={i} className={`step-item${s.done ? ' done' : s.active ? ' active' : ''}`}>
              <div className={`step-dot${s.done ? ' filled' : ''}`}>
                {s.done ? '✓' : i + 1}
              </div>
              <span>{s.label}</span>
            </div>
            {i < steps.length - 1 && <div className="step-line" key={`l${i}`} />}
          </>
        ))}
      </div>

      {/* Phase: Upload */}
      {phase === PHASE.UPLOAD && (
        <>
          <div
            className={`upload-zone${drag ? ' drag' : ''}`}
            onClick={() => fileRef.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]) }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <p style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>Chụp hoặc chọn ảnh bảng</p>
            <p style={{ fontSize: 13, color: 'var(--gray-500)' }}>Chụp thẳng, đủ ánh sáng, tránh bóng</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files[0])}
          />

          <div style={{ marginTop: 16 }}>
            <label style={{ fontSize: 13, color: 'var(--gray-500)', display: 'block', marginBottom: 6 }}>
              Tuần bắt đầu (thứ 2)
            </label>
            <input
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
            />
          </div>
        </>
      )}

      {/* Phase: Loading */}
      {phase === PHASE.LOADING && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <div className="spinner" style={{ marginBottom: 20 }} />
          <p style={{ fontWeight: 600, fontSize: 16 }}>AI đang đọc bảng...</p>
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 6 }}>Nhận diện tên & số tiền</p>
          {imagePreview && (
            <img
              src={imagePreview}
              alt="preview"
              style={{ width: '100%', maxWidth: 300, borderRadius: 12, marginTop: 20, opacity: .6 }}
            />
          )}
        </div>
      )}

      {/* Phase: Confirm */}
      {phase === PHASE.CONFIRM && (
        <>
          <div
            style={{
              display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', marginBottom: 6
            }}
          >
            <p style={{ fontSize: 13, color: 'var(--gray-500)' }}>
              Sửa nếu AI đọc sai, rồi bấm Lưu
            </p>
            <span className="badge badge-amber">Kiểm tra lại</span>
          </div>

          {aiRows.map((row, rIdx) => (
            <div className="card" key={rIdx} style={{ marginBottom: 12 }}>
              {/* Tên khách */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--gray-500)" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" />
                </svg>
                <input
                  type="text"
                  value={row.customer_name}
                  onChange={(e) => updateRowName(rIdx, e.target.value)}
                  placeholder="Tên khách"
                  style={{ flex: 1, padding: '6px 10px', fontSize: 14, fontWeight: 600 }}
                />
              </div>

              <div className="divider" style={{ margin: '0 0 10px' }} />

              {/* Entries */}
              {row.entries.map((entry, eIdx) => (
                <div
                  key={eIdx}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: !entry.confident ? '8px' : '6px 0',
                    borderBottom: eIdx < row.entries.length - 1 ? '0.5px solid var(--gray-100)' : 'none',
                    background: !entry.confident ? 'var(--amber-bg)' : 'transparent',
                    borderRadius: !entry.confident ? 8 : 0,
                    margin: !entry.confident ? '2px -4px' : 0
                  }}
                >
                  <select
                    value={entry.day}
                    onChange={(e) => updateEntry(rIdx, eIdx, 'day', e.target.value)}
                    style={{ width: 60, padding: '5px 4px', fontSize: 13, fontWeight: 600 }}
                  >
                    {DAYS.map((d) => <option key={d}>{d}</option>)}
                  </select>

                  <input
                    type="number"
                    value={entry.amount}
                    onChange={(e) => updateEntry(rIdx, eIdx, 'amount', e.target.value)}
                    style={{ flex: 1, padding: '6px 10px', fontSize: 15, fontWeight: 600, textAlign: 'right' }}
                  />
                  <span style={{ fontSize: 13, color: 'var(--gray-500)', whiteSpace: 'nowrap' }}>nghìn đ</span>

                  {!entry.confident && (
                    <span style={{ fontSize: 10, color: 'var(--amber)', whiteSpace: 'nowrap' }}>?</span>
                  )}

                  <button
                    onClick={() => deleteEntry(rIdx, eIdx)}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--red)', padding: 4, fontSize: 16
                    }}
                  >✕</button>
                </div>
              ))}

              <button
                onClick={() => addEntry(rIdx)}
                className="btn btn-secondary btn-sm"
                style={{ marginTop: 10, width: '100%' }}
              >
                + Thêm lần mua
              </button>
            </div>
          ))}

          <button onClick={addRow} className="btn btn-secondary" style={{ marginBottom: 10 }}>
            + Thêm khách bị thiếu
          </button>
          <button onClick={handleSave} className="btn btn-primary">
            ✓ Xác nhận & Lưu tuần {weekLabel}
          </button>
        </>
      )}

      {/* Phase: Done */}
      {phase === PHASE.DONE && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'var(--green-bg)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', fontSize: 28
          }}>✓</div>
          <p style={{ fontWeight: 700, fontSize: 18, marginBottom: 6 }}>Đã lưu xong!</p>
          <p style={{ fontSize: 14, color: 'var(--gray-500)' }}>Tuần {weekLabel}</p>
          <button onClick={reset} className="btn btn-secondary" style={{ marginTop: 24 }}>
            Chụp bảng tuần khác
          </button>
        </div>
      )}
    </div>
  )
}