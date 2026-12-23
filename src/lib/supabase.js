import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)

// Supabase báo lỗi qua { error }, hàm này đổi thành throw để try/catch bắt được
export async function run(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

// Mỗi lần API chỉ trả tối đa 1000 dòng nên phải lấy theo trang.
// build() phải trả về một query mới.
export async function fetchAll(build) {
  const size = 1000
  let rows = []
  for (let from = 0; ; from += size) {
    const page = await run(build().order('id').range(from, from + size - 1))
    rows = rows.concat(page)
    if (page.length < size) return rows
  }
}
