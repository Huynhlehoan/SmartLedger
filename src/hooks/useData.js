import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase, run, fetchAll } from '../lib/supabase'
import dayjs from 'dayjs'

// ─── CUSTOMERS ───────────────────────────────────────────────
export function useCustomers() {
  return useQuery({
    queryKey: ['customers'],
    queryFn: () => fetchAll(() => supabase.from('customers').select('*').order('name'))
  })
}

export function useCreateCustomer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data) => run(supabase.from('customers').insert(data).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] })
  })
}

// ─── TRANSACTIONS ─────────────────────────────────────────────
export function useTransactions(customerId, month) {
  // month: 'YYYY-MM'
  const start = month ? `${month}-01` : null
  const end = month ? dayjs(start).endOf('month').format('YYYY-MM-DD') : null

  return useQuery({
    queryKey: ['transactions', customerId, month],
    queryFn: () => fetchAll(() => {
      let q = supabase.from('transactions').select('*').order('week_start').order('day_of_week')
      if (customerId) q = q.eq('customer', customerId)
      if (start) q = q.gte('week_start', start).lte('week_start', end)
      return q
    }),
    enabled: true
  })
}

export function useCreateTransactions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (transactions) => {
      // Chèn một lần: hoặc lưu hết, hoặc không lưu dòng nào
      return run(supabase.from('transactions').insert(transactions))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
    }
  })
}

export function useDeleteTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id) => run(supabase.from('transactions').delete().eq('id', id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
    }
  })
}

// ─── PAYMENTS ─────────────────────────────────────────────────
export function usePayments(customerId, month) {
  const start = month ? `${month}-01` : null
  const end = month ? dayjs(start).endOf('month').format('YYYY-MM-DD') : null

  return useQuery({
    queryKey: ['payments', customerId, month],
    queryFn: () => fetchAll(() => {
      let q = supabase.from('payments').select('*').order('paid_date', { ascending: false })
      if (customerId) q = q.eq('customer', customerId)
      if (start) q = q.gte('paid_date', start).lte('paid_date', end)
      return q
    })
  })
}

export function useCreatePayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data) => run(supabase.from('payments').insert(data)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['summary'] })
    }
  })
}

// ─── SUMMARY (tổng hợp cuối tháng) ───────────────────────────
export function useMonthSummary(month) {
  const { data: customers } = useCustomers()
  const { data: txns } = useTransactions(null, month)
  const { data: payments } = usePayments(null, month)

  return useQuery({
    queryKey: ['summary', month],
    queryFn: async () => {
      const start = `${month}-01`
      const end = dayjs(start).endOf('month').format('YYYY-MM-DD')

      const allCustomers = await fetchAll(() => supabase.from('customers').select('*').order('name'))
      const allTxns = await fetchAll(() =>
        supabase.from('transactions').select('*').gte('week_start', start).lte('week_start', end))
      const allPayments = await fetchAll(() =>
        supabase.from('payments').select('*').gte('paid_date', start).lte('paid_date', end))

      return allCustomers.map((c) => {
        const cTxns = allTxns.filter((t) => t.customer === c.id)
        const cPays = allPayments.filter((p) => p.customer === c.id)
        const totalDebt = cTxns.reduce((s, t) => s + t.amount, 0)
        const totalPaid = cPays.reduce((s, p) => s + p.amount, 0)
        return {
          customer: c,
          totalDebt,
          totalPaid,
          remaining: totalDebt - totalPaid,
          txnCount: cTxns.length
        }
      }).filter((r) => r.txnCount > 0)
    },
    enabled: !!month
  })
}
