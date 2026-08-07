import PocketBase from 'pocketbase'

// Đổi URL này thành URL PocketBase của bạn
// Local: http://127.0.0.1:8090
// Fly.io: https://your-app.fly.dev
const PB_URL = import.meta.env.VITE_PB_URL || 'http://127.0.0.1:8090'

export const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

export const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
