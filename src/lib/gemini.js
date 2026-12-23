import dayjs from 'dayjs'
import { supabase } from './supabase'

// Ảnh được gửi lên Edge Function "scan", Gemini key nằm trên server
export async function scanBoardImage(imageBase64, mimeType = 'image/jpeg', existingCustomers = []) {
  const { data, error } = await supabase.functions.invoke('scan', {
    body: { imageBase64, mimeType, customerNames: existingCustomers.map(c => c.name) }
  })
  if (error) {
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error || error.message)
  }
  return data
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function getWeekStart(date = new Date()) {
  const d = dayjs(date)
  const day = d.day()
  const diff = day === 0 ? -6 : 1 - day
  return d.add(diff, 'day').format('YYYY-MM-DD')
}
