import { createClient } from 'npm:@supabase/supabase-js@2'

const MODEL = 'gemini-3.8-flash'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function buildPrompt(names: string[]) {
  const customerList = names.length > 0
    ? `Danh sach khach hang hien co:\n${names.map((n) => `- "${n}"`).join('\n')}\n\nNeu ten tren bang GIONG hoac VIET TAT cua ten trong danh sach, dung DUNG ten do. Chi tao ten moi neu chac chan la khach chua co.`
    : 'Chua co khach hang nao.'

  return `Ban dang doc anh bang ghi no cua mot tiem tap hoa Viet Nam.

Cau truc bang:
- Moi hang la 1 khach hang
- Dau hang la ten khach (viet tat hoac ten thuong goi)
- Tiep theo la cac cot ngay: T2, T3, T4, T5, T6, T7, CN
- Ben duoi moi ngay la so tien nghin dong (VD: 30 = 30.000d)
- Cung 1 ngay co the co nhieu so tien (mua nhieu lan)

QUAN TRONG ve ngay:
- Doc DUNG ngay duoc ghi tren bang, KHONG tu doan hay mac dinh
- Neu bang bat dau tu T4 thi entry dau tien la T4, khong phai T2
- Neu khong doc ro ngay, de confident = false

${customerList}

Tra ve JSON theo dinh dang sau, KHONG viet gi them ngoai JSON:
{
  "rows": [
    {
      "customer_name": "Ten khach",
      "entries": [
        { "day": "T4", "amount": 30, "confident": true },
        { "day": "T4", "amount": 15, "confident": true },
        { "day": "T6", "amount": 20, "confident": false }
      ]
    }
  ],
  "note": "Ghi chu neu co chu mo hoac kho doc"
}

Truong "confident": true neu doc ro, false neu khong chac.
Neu khong doc duoc ten khach thi ghi "???".`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    // Chỉ người đã đăng nhập VÀ có email trong allowed_emails mới được gọi
    const db = createClient(Deno.env.get('SUPABASE_URL')!, req.headers.get('apikey') ?? '', {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
    })
    const { data: allowed } = await db.rpc('is_allowed')
    if (allowed !== true) return reply({ error: 'Bạn chưa được cấp quyền' }, 401)

    const key = Deno.env.get('GEMINI_API_KEY')
    if (!key) return reply({ error: 'Chưa đặt secret GEMINI_API_KEY' }, 500)

    const { imageBase64, mimeType, customerNames = [] } = await req.json()

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(customerNames) }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
        generationConfig: { maxOutputTokens: 16384, responseMimeType: 'application/json' }
      })
    })

    const data = await res.json()
    if (!res.ok) return reply({ error: data?.error?.message ?? 'Gemini API lỗi' }, 502)

    const text: string = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
    const match = text.match(/\{[\s\S]*\}/)
    if (!match) return reply({ error: 'AI trả về không đúng định dạng. Thử chụp lại ảnh rõ hơn.' }, 502)
    return reply(JSON.parse(match[0]))
  } catch (e) {
    return reply({ error: (e as Error).message }, 500)
  }
})
