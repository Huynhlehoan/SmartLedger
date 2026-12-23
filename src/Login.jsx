import { useState } from 'react'
import toast from 'react-hot-toast'
import { supabase } from './lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) toast.error('Sai email hoặc mật khẩu')
  }

  return (
    <form onSubmit={submit} style={{ maxWidth: 360, margin: '0 auto', padding: '80px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1 style={{ fontSize: 22 }}>Sổ Tạp Hoá</h1>
      <input type="text" inputMode="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" autoComplete="current-password" placeholder="Mật khẩu" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn btn-primary" disabled={busy}>Đăng nhập</button>
    </form>
  )
}
