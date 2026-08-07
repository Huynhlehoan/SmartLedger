import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { pb } from '../lib/pb'
import dayjs from 'dayjs'

// ─── CUSTOMERS ───────────────────────────────────────────────
export function useCustomers() {
  return useQuery({
    queryKey: ['customers'],
    queryFn: () => pb.collection('customers').getFullList({ sort: 'name' })
  })
}

export function useCreateCustomer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data) => pb.collection('customers').create(data),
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
    queryFn: () => {
      let filter = customerId ? `customer="${customerId}"` : ''
      if (start) {
        const dateFilter = `week_start>="${start}" && week_start<="${end}"`
        filter = filter ? `${filter} && ${dateFilter}` : dateFilter
      }
      return pb.collection('transactions').getFullList({
        filter,
        sort: 'week_start,day_of_week',
        expand: 'customer'
      })
    },
    enabled: true
  })
}

export function useCreateTransactions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (transactions) => {
      // Bulk create
      return Promise.all(
        transactions.map((t) => pb.collection('transactions').create(t))
      )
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
    mutationFn: (id) => pb.collection('transactions').delete(id),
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
    queryFn: () => {
      let filter = customerId ? `customer="${customerId}"` : ''
      if (start) {
        const dateFilter = `paid_date>="${start}" && paid_date<="${end}"`
        filter = filter ? `${filter} && ${dateFilter}` : dateFilter
      }
      return pb.collection('payments').getFullList({ filter, sort: '-paid_date' })
    }
  })
}

export function useCreatePayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data) => pb.collection('payments').create(data),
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
      const allCustomers = await pb.collection('customers').getFullList({ sort: 'name' })
      const start = `${month}-01`
      const end = dayjs(start).endOf('month').format('YYYY-MM-DD')

      const allTxns = await pb.collection('transactions').getFullList({
        filter: `week_start>="${start}" && week_start<="${end}"`
      })
      const allPayments = await pb.collection('payments').getFullList({
        filter: `paid_date>="${start}" && paid_date<="${end}"`
      })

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

// ─── SCAN LOGS ────────────────────────────────────────────────
export function useCreateScanLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ imageFile, rawAiOutput, weekStart }) => {
      const formData = new FormData()
      formData.append('image', imageFile)
      formData.append('raw_ai_output', JSON.stringify(rawAiOutput))
      formData.append('week_start', weekStart)
      formData.append('confirmed', false)
      return pb.collection('scan_logs').create(formData)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scan_logs'] })
  })
}
