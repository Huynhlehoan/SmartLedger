import { useState } from 'react'
import dayjs from 'dayjs'
import { useMonthSummary } from '../hooks/useData'

const THIS_MONTH = dayjs().format('YYYY-MM')

export default function ReportPage() {
  const [month, setMonth] = useState(THIS_MONTH)
  const { data: summary = [], isLoading } = useMonthSummary(month)

  const totalDebt = summary.reduce((s, r) => s + r.totalDebt, 0)
  const totalPaid = summary.reduce((s, r) => s + r.totalPaid, 0)
  const totalRemain = summary.reduce((s, r) => s + r.remaining, 0)
  const monthLabel = dayjs(month + '-01').format('MMMM/YYYY')

  function handlePrint() {
    window.print()
  }

  return (
    <div>
      <div style={{ paddingTop: 8, marginBottom: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Báo cáo tháng</h1>
      </div>

      <input
        type="month"
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        style={{ marginBottom: 16, width: '100%' }}
      />

      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
        <div style={{ background: 'var(--gray-50)', borderRadius: 12, padding: '14px' }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>Phát sinh</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{totalDebt.toLocaleString()}k</div>
        </div>
        <div style={{ background: 'var(--green-bg)', borderRadius: 12, padding: '14px' }}>
          <div style={{ fontSize: 11, color: 'var(--green-dark)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>Đã thu</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--green)' }}>{totalPaid.toLocaleString()}k</div>
        </div>
      </div>

      <div style={{ background: totalRemain > 0 ? 'var(--red-bg)' : 'var(--green-bg)', borderRadius: 12, padding: '14px 18px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 12, color: totalRemain > 0 ? 'var(--red-dark)' : 'var(--green-dark)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em' }}>
            {totalRemain > 0 ? 'Còn phải thu' : 'Thu đủ tháng này'}
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, color: totalRemain > 0 ? 'var(--red)' : 'var(--green)', marginTop: 2 }}>
            {Math.abs(totalRemain).toLocaleString()}k
          </div>
        </div>
        <span style={{ fontSize: 32 }}>{totalRemain > 0 ? '📋' : '✅'}</span>
      </div>

      {/* Danh sách */}
      <div className="section-title">Chi tiết từng khách</div>

      {isLoading && <div style={{ textAlign: 'center', padding: 32 }}><div className="spinner" /></div>}

      {!isLoading && summary.length === 0 && (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ width: 48, height: 48, opacity: .3, margin: '0 auto 12px', display: 'block' }}>
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
          </svg>
          <p>Chưa có dữ liệu tháng này</p>
        </div>
      )}

      {summary
        .sort((a, b) => b.remaining - a.remaining)
        .map((r) => {
          const status = r.remaining <= 0 ? 'green' : r.totalPaid > 0 ? 'amber' : 'red'
          return (
            <div key={r.customer.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '12px 0',
              borderBottom: '0.5px solid var(--gray-100)'
            }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{r.customer.name}</div>
                <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
                  {r.txnCount} lần · phát sinh {r.totalDebt.toLocaleString()}k
                  {r.totalPaid > 0 && ` · trả ${r.totalPaid.toLocaleString()}k`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, fontSize: 18, color: `var(--${status})` }}>
                  {r.remaining > 0 ? r.remaining.toLocaleString() + 'k' : 'Đủ'}
                </div>
                <span className={`badge badge-${status}`} style={{ fontSize: 10 }}>
                  {r.remaining <= 0 ? 'Xong' : r.totalPaid > 0 ? 'Còn lại' : 'Chưa trả'}
                </span>
              </div>
            </div>
          )
        })}

      {/* Buttons */}
      {summary.length > 0 && (
        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button onClick={handlePrint} className="btn btn-primary">
            🖨️ In báo cáo tháng {dayjs(month + '-01').format('MM/YYYY')}
          </button>
          <button
            onClick={() => {
              const text = [
                `SỔ NỢ THÁNG ${dayjs(month + '-01').format('MM/YYYY')}`,
                `Tổng phát sinh: ${totalDebt.toLocaleString()}k`,
                `Đã thu: ${totalPaid.toLocaleString()}k`,
                `Còn lại: ${totalRemain.toLocaleString()}k`,
                '---',
                ...summary.map((r) => `${r.customer.name}: ${r.remaining > 0 ? r.remaining + 'k còn thiếu' : 'đã đủ'}`)
              ].join('\n')
              navigator.clipboard?.writeText(text)
                .then(() => alert('Đã copy! Paste vào Zalo/nhắn tin tuỳ ý.'))
                .catch(() => alert(text))
            }}
            className="btn btn-secondary"
          >
            📋 Copy tóm tắt (gửi Zalo)
          </button>
        </div>
      )}
    </div>
  )
}
