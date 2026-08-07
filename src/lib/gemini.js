import { GEMINI_KEY } from './pb'
import dayjs from 'dayjs'

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'

function buildPrompt(existingCustomers = []) {
  const customerList = existingCustomers.length > 0
    ? `Danh sach khach hang hien co:\n${existingCustomers.map(c => `- "${c.name}"`).join('\n')}\n\nNeu ten tren bang GIONG hoac VIET TAT cua ten trong danh sach, dung DUNG ten do. Chi tao ten moi neu chac chan la khach chua co.`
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

export async function scanBoardImage(imageBase64, mimeType = 'image/jpeg', existingCustomers = []) {
  if (!GEMINI_KEY) throw new Error('Thieu VITE_GEMINI_API_KEY trong file .env')

  const prompt = buildPrompt(existingCustomers)

  const res = await fetch(`${GEMINI_URL}?key=${GEMINI_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 8192 }
    })
  })

  if (!res.ok) {
    const err = await res.json()
    throw new Error(err?.error?.message || 'Gemini API loi')
  }

  const data = await res.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const clean = text.replace(/```json|```/g, '').trim()

  try {
    return JSON.parse(clean)
  } catch {
    console.error('Gemini raw response:', text)
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      try { return JSON.parse(jsonMatch[0]) } catch { }
    }
    throw new Error('AI tra ve khong dung dinh dang. Thu chup lai anh ro hon.')
  }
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