import { useState } from 'react'
import dayjs from 'dayjs'
import toast from 'react-hot-toast'
import {
  useCustomers, useTransactions, usePayments,
  useCreateCustomer, useCreatePayment,
  useDeleteTransaction
} from '../hooks/useData'
import { supabase, run, fetchAll } from '../lib/supabase'
import { useQueryClient } from '@tanstack/react-query'

const THIS_MONTH = dayjs().format('YYYY-MM')
const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function CustomersPage() {
  const [selected, setSelected] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [month, setMonth] = useState(THIS_MONTH)

  if (selected) {
    return (
      <CustomerDetail
        customer={selected}
        month={month}
        onBack={() => setSelected(null)}
        onMonthChange={setMonth}
      />
    )
  }

  return (
    <CustomerList
      month={month}
      onMonthChange={setMonth}
      onSelect={setSelected}
      showAdd={showAdd}
      setShowAdd={setShowAdd}
    />
  )
}

// ── Danh sách ────────────────────────────────────────────────
function CustomerList({ month, onMonthChange, onSelect, showAdd, setShowAdd }) {
  const { data: customers = [], isLoading } = useCustomers()
  const { data: allTxns = [] } = useTransactions(null, month)
  const { data: allPays = [] } = usePayments(null, month)
  const createCustomer = useCreateCustomer()
  const [newName, setNewName] = useState('')

  const summary = customers.map((c) => {
    const debt = allTxns.filter((t) => t.customer === c.id).reduce((s, t) => s + t.amount, 0)
    const paid = allPays.filter((p) => p.customer === c.id).reduce((s, p) => s + p.amount, 0)
    return { ...c, debt, paid, remaining: debt - paid }
  }).filter((c) => c.debt > 0)

  async function handleAdd() {
    if (!newName.trim()) return
    await createCustomer.mutateAsync({ name: newName.trim() })
    setNewName('')
    setShowAdd(false)
    toast.success('Da them khach hang')
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, marginBottom: 16 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>Khach hang</h1>
        <button onClick={() => setShowAdd(!showAdd)} className="btn btn-secondary btn-sm">+ Them</button>
      </div>

      <input type="month" value={month} onChange={(e) => onMonthChange(e.target.value)} style={{ marginBottom: 16, width: '100%' }} />

      {showAdd && (
        <div className="card" style={{ marginBottom: 16 }}>
          <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Them khach hang moi</p>
          <input type="text" placeholder="Ten khach hang" value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            style={{ marginBottom: 8 }} />
          <button onClick={handleAdd} className="btn btn-primary">Them</button>
        </div>
      )}

      {isLoading && <div style={{ textAlign: 'center', padding: 32 }}><div className="spinner" /></div>}

      {!isLoading && summary.length === 0 && (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" />
          </svg>
          <p>Chua co khach nao thang nay</p>
        </div>
      )}

      {summary.map((c) => {
        const status = c.remaining <= 0 ? 'green' : c.paid > 0 ? 'amber' : 'red'
        const label = c.remaining <= 0 ? 'Da du' : c.paid > 0 ? 'Tra 1 phan' : 'Con thieu'
        return (
          <div key={c.id} className="card"
            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            onClick={() => onSelect(c)}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>{c.name}</div>
              <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 2 }}>Tong: {c.debt.toLocaleString()}k</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className={`money-big money-${status}`} style={{ fontSize: 20 }}>
                {c.remaining > 0 ? c.remaining.toLocaleString() : 0}k
              </div>
              <span className={`badge badge-${status}`}>{label}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Chi tiet 1 khach ─────────────────────────────────────────
function CustomerDetail({ customer, month, onBack, onMonthChange }) {
  const qc = useQueryClient()
  const { data: txns = [] } = useTransactions(customer.id, month)
  const { data: payments = [] } = usePayments(customer.id, month)
  const createPayment = useCreatePayment()
  const deleteTxn = useDeleteTransaction()
  const [payAmount, setPayAmount] = useState('')
  const [showPayForm, setShowPayForm] = useState(false)
  const [editingTxn, setEditingTxn] = useState(null) // { id, day_of_week, amount }
  const [addingToWeek, setAddingToWeek] = useState(null)
  const [editingWeek, setEditingWeek] = useState(null) // { oldWeekStart, newWeekStart }

  const totalDebt = txns.reduce((s, t) => s + t.amount, 0)
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0)
  const remaining = totalDebt - totalPaid

  const byWeek = txns.reduce((acc, t) => {
    const key = t.week_start
    if (!acc[key]) acc[key] = []
    acc[key].push(t)
    return acc
  }, {})
  const weekKeys = Object.keys(byWeek).sort()

  async function handlePay() {
    const amount = Number(payAmount)
    if (!amount || amount <= 0) return toast.error('Nhap so tien hop le')
    await createPayment.mutateAsync({ customer: customer.id, amount, paid_date: dayjs().format('YYYY-MM-DD') })
    setPayAmount('')
    setShowPayForm(false)
    toast.success(`Da ghi ${amount.toLocaleString()}k tien tra`)
  }

  async function handleSaveTxn() {
    if (!editingTxn) return
    const toastId = toast.loading('Dang luu...')
    try {
      await run(supabase.from('transactions').update({
        day_of_week: editingTxn.day_of_week,
        amount: Number(editingTxn.amount),
        week_start: editingTxn.week_start
      }).eq('id', editingTxn.id))
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
      setEditingTxn(null)
      toast.success('Da cap nhat', { id: toastId })
    } catch (e) {
      toast.error('Loi: ' + e.message, { id: toastId })
    }
  }

  async function handleSaveWeek() {
    if (!editingWeek) return
    // Canh bao neu doi sang thang khac
    const oldMonth = editingWeek.oldWeekStart.slice(0, 7)
    const newMonth = editingWeek.newWeekStart.slice(0, 7)
    if (oldMonth !== newMonth) {
      const ok = confirm(
        'Tuan moi thuoc thang ' + newMonth + ' (khac thang dang xem ' + oldMonth + ').\n' +
        'Data se chuyen sang thang do, ban can doi sang thang ' + newMonth + ' de xem lai.\n\nTiep tuc?'
      )
      if (!ok) return
    }
    const toastId = toast.loading('Dang cap nhat ca tuan...')
    try {
      // Lay truc tiep tu entries hien tai (tranh byWeek co the da stale)
      const allEntries = await fetchAll(() => supabase.from('transactions').select('*')
        .eq('customer', customer.id).eq('week_start', editingWeek.oldWeekStart))
      if (allEntries.length === 0) {
        toast.error('Khong tim thay giao dich nao trong tuan nay', { id: toastId })
        return
      }
      await Promise.all(
        allEntries.map(t =>
          run(supabase.from('transactions').update({ week_start: editingWeek.newWeekStart }).eq('id', t.id))
        )
      )
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
      setEditingWeek(null)
      toast.success(`Da doi tuan cho ${allEntries.length} giao dich`, { id: toastId })
    } catch (e) {
      toast.error('Loi: ' + e.message, { id: toastId })
    }
  }

  async function handleDeleteTxn(id) {
    if (!confirm('Xoa giao dich nay?')) return
    await deleteTxn.mutateAsync(id)
    toast.success('Da xoa')
  }

  async function handleAddTxn(weekStart) {
    if (!addingToWeek) return
    const toastId = toast.loading('Dang them...')
    try {
      await run(supabase.from('transactions').insert({
        customer: customer.id,
        amount: Number(addingToWeek.amount),
        day_of_week: addingToWeek.day,
        week_start: weekStart
      }))
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
      setAddingToWeek(null)
      toast.success('Da them giao dich', { id: toastId })
    } catch (e) {
      toast.error('Loi: ' + e.message, { id: toastId })
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8, marginBottom: 16 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, color: 'var(--gray-800)', padding: 0 }}>←</button>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>{customer.name}</h1>
      </div>

      <input type="month" value={month} onChange={(e) => onMonthChange(e.target.value)} style={{ marginBottom: 16, width: '100%' }} />

      {/* Tong quan */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
        <div style={{ background: 'var(--gray-50)', borderRadius: 12, padding: '12px 14px' }}>
          <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 4 }}>Phat sinh</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{totalDebt.toLocaleString()}k</div>
        </div>
        <div style={{ background: remaining > 0 ? 'var(--red-bg)' : 'var(--green-bg)', borderRadius: 12, padding: '12px 14px' }}>
          <div style={{ fontSize: 12, color: remaining > 0 ? 'var(--red-dark)' : 'var(--green-dark)', marginBottom: 4 }}>
            {remaining > 0 ? 'Con thieu' : 'Da tra du'}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, color: remaining > 0 ? 'var(--red)' : 'var(--green)' }}>
            {Math.abs(remaining).toLocaleString()}k
          </div>
        </div>
      </div>

      {/* Chi tiet tung tuan */}
      {weekKeys.length === 0 && <div className="empty"><p>Khong co giao dich thang nay</p></div>}

      {weekKeys.map((wk) => {
        const entries = byWeek[wk]
        const weekTotal = entries.reduce((s, t) => s + t.amount, 0)
        const wStart = dayjs(wk)
        const wEnd = wStart.add(6, 'day')
        const isAddingHere = addingToWeek?.weekStart === wk

        return (
          <div className="card" key={wk} style={{ marginBottom: 12 }}>
            {editingWeek?.oldWeekStart === wk ? (
              /* Edit week mode */
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 600, marginBottom: 4 }}>
                  Chuyen {byWeek[wk]?.length || 0} giao dich sang tuan khac:
                </div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 8 }}>
                  Chon bat ky ngay nao trong tuan dung — he thong tu tinh ra Thu 2
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="date" value={editingWeek.pickedDate}
                    onChange={(e) => {
                      if (!e.target.value) return
                      const d = dayjs(e.target.value)
                      const dow = d.day() // 0=CN
                      const diff = dow === 0 ? -6 : 1 - dow
                      const monday = d.add(diff, 'day').format('YYYY-MM-DD')
                      setEditingWeek(p => ({ ...p, pickedDate: e.target.value, newWeekStart: monday }))
                    }}
                    style={{ flex: 1, padding: '6px 10px', fontSize: 14 }} />
                </div>
                {editingWeek.newWeekStart && (
                  <div style={{ fontSize: 12, color: 'var(--green)', fontWeight: 600, marginTop: 6 }}>
                    => Tuan: {dayjs(editingWeek.newWeekStart).format('DD/MM')} - {dayjs(editingWeek.newWeekStart).add(6, 'day').format('DD/MM/YYYY')}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button onClick={handleSaveWeek}
                    style={{ flex: 1, background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px', cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
                    Luu ca tuan
                  </button>
                  <button onClick={() => setEditingWeek(null)}
                    style={{ background: 'var(--gray-50)', border: '0.5px solid var(--gray-100)', borderRadius: 8, padding: '10px 14px', cursor: 'pointer', fontSize: 14 }}>
                    Huy
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--gray-500)' }}>
                  Tuan {wStart.format('DD/MM')} - {wEnd.format('DD/MM')}
                </div>
                <button
                  onClick={() => setEditingWeek({ oldWeekStart: wk, newWeekStart: wk, pickedDate: wk })}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--blue)', fontWeight: 600, padding: '2px 6px' }}>
                  Sua ca tuan
                </button>
              </div>
            )}

            {entries.map((t, i) => {
              const isEditing = editingTxn?.id === t.id
              return (
                <div key={t.id} style={{
                  padding: '8px 0',
                  borderBottom: i < entries.length - 1 ? '0.5px solid var(--gray-100)' : 'none'
                }}>
                  {isEditing ? (
                    /* Edit mode */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--gray-500)', width: 40 }}>Ngay</span>
                        <select value={editingTxn.day_of_week}
                          onChange={(e) => setEditingTxn(p => ({ ...p, day_of_week: e.target.value }))}
                          style={{ width: 70, padding: '5px 4px', fontSize: 13, fontWeight: 600 }}>
                          {DAYS.map(d => <option key={d}>{d}</option>)}
                        </select>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--gray-500)', width: 40 }}>Tuan</span>
                        <input type="date" value={editingTxn.week_start}
                          onChange={(e) => setEditingTxn(p => ({ ...p, week_start: e.target.value }))}
                          style={{ flex: 1, padding: '5px 8px', fontSize: 13 }} />
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: 'var(--gray-500)', width: 40 }}>Tien</span>
                        <input type="number" value={editingTxn.amount}
                          onChange={(e) => setEditingTxn(p => ({ ...p, amount: e.target.value }))}
                          style={{ flex: 1, padding: '6px 10px', fontSize: 14, fontWeight: 600, textAlign: 'right' }} />
                        <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>k</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={handleSaveTxn} style={{ flex: 1, background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Luu</button>
                        <button onClick={() => setEditingTxn(null)} style={{ background: 'var(--gray-50)', border: '0.5px solid var(--gray-100)', borderRadius: 8, padding: '8px 14px', cursor: 'pointer', fontSize: 13 }}>Huy</button>
                      </div>
                    </div>
                  ) : (
                    /* View mode */
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="day-tag">{t.day_of_week}</span>
                        {t.note && <span style={{ fontSize: 13, color: 'var(--gray-500)' }}>{t.note}</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontWeight: 600, fontSize: 15 }}>{t.amount.toLocaleString()}k</span>
                        <button onClick={() => setEditingTxn({ id: t.id, day_of_week: t.day_of_week, amount: t.amount, week_start: t.week_start })}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--blue)', padding: 2 }} title="Sua">✏️</button>
                        <button onClick={() => handleDeleteTxn(t.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--red)', padding: 2 }} title="Xoa">🗑️</button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {/* Add transaction to this week */}
            {isAddingHere ? (
              <div style={{ marginTop: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
                <select value={addingToWeek.day}
                  onChange={(e) => setAddingToWeek(p => ({ ...p, day: e.target.value }))}
                  style={{ width: 60, padding: '5px 4px', fontSize: 13, fontWeight: 600 }}>
                  {DAYS.map(d => <option key={d}>{d}</option>)}
                </select>
                <input type="number" placeholder="So tien" value={addingToWeek.amount}
                  onChange={(e) => setAddingToWeek(p => ({ ...p, amount: e.target.value }))}
                  style={{ flex: 1, padding: '6px 10px', fontSize: 14, textAlign: 'right' }} autoFocus />
                <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>k</span>
                <button onClick={() => handleAddTxn(wk)} style={{ background: 'var(--green)', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Them</button>
                <button onClick={() => setAddingToWeek(null)} style={{ background: 'var(--gray-50)', border: '0.5px solid var(--gray-100)', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontSize: 13 }}>Huy</button>
              </div>
            ) : (
              <button onClick={() => setAddingToWeek({ weekStart: wk, day: 'T2', amount: '' })}
                style={{ marginTop: 8, background: 'none', border: 'none', color: 'var(--green)', cursor: 'pointer', fontSize: 13, fontWeight: 600, padding: '4px 0' }}>
                + Them giao dich vao tuan nay
              </button>
            )}

            <div className="divider" />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 14 }}>
              <span>Cong tuan</span>
              <span>{weekTotal.toLocaleString()}k</span>
            </div>
          </div>
        )
      })}

      {/* Lich su tra tien */}
      {payments.length > 0 && (
        <>
          <div className="section-title">Da tra</div>
          {payments.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '0.5px solid var(--gray-100)' }}>
              <span style={{ fontSize: 14, color: 'var(--gray-500)' }}>{dayjs(p.paid_date).format('DD/MM/YYYY')}</span>
              <span style={{ fontWeight: 600, color: 'var(--green)', fontSize: 14 }}>- {p.amount.toLocaleString()}k</span>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontWeight: 700, fontSize: 15 }}>
            <span>Tong da tra</span>
            <span style={{ color: 'var(--green)' }}>{totalPaid.toLocaleString()}k</span>
          </div>
        </>
      )}

      {/* Ghi tien tra */}
      <div className="section-title">Ghi tien tra</div>
      {!showPayForm ? (
        <button onClick={() => setShowPayForm(true)} className="btn btn-primary">+ Khach vua tra tien</button>
      ) : (
        <div className="card">
          <p style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 10 }}>{customer.name} tra bao nhieu?</p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
            <input type="number" placeholder="So tien" value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)} style={{ flex: 1 }} autoFocus />
            <span style={{ fontSize: 13, color: 'var(--gray-500)', whiteSpace: 'nowrap' }}>nghin d</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handlePay} className="btn btn-primary" style={{ flex: 1 }}>Luu</button>
            <button onClick={() => setShowPayForm(false)} className="btn btn-secondary btn-sm">Huy</button>
          </div>
        </div>
      )}
    </div>
  )
}