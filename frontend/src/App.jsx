
import { useEffect, useState } from 'react'
import api from './lib/api'

export default function App() {
  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    async function checkSession() {
      try {
        const response = await api.get('/api/auth/me')

        if (mounted) {
          setUser(response.data.user)
        }
      } catch {
        if (mounted) {
          setUser(null)
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    }

    checkSession()

    return () => {
      mounted = false
    }
  }, [])

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await api.get('/sanctum/csrf-cookie')

      const response = await api.post('/api/auth/login', {
        email,
        password,
      })

      setUser(response.data.user)
      setPassword('')
    } catch (err) {
      if (err.response?.status === 422) {
        setError(
          err.response.data.errors?.email?.[0] ??
          'Email atau password tidak valid.',
        )
      } else if (err.response?.status === 419) {
        setError('Sesi keamanan kedaluwarsa. Silakan coba kembali.')
      } else {
        setError('Login gagal. Periksa koneksi atau konfigurasi server.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLogout() {
    setError('')

    try {
      await api.post('/api/auth/logout')
      setUser(null)
      setEmail('')
      setPassword('')
    } catch {
      setError('Logout gagal. Silakan coba kembali.')
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-slate-950 text-slate-300">
        Memeriksa sesi...
      </main>
    )
  }

  if (user) {
    return (
      <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
        <section className="mx-auto mt-20 max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8">
          <p className="text-sm text-emerald-400">Authentication successful</p>
          <h1 className="mt-3 text-2xl font-semibold">
            Welcome, {user.name}
          </h1>

          <div className="mt-6 space-y-3 text-sm text-slate-300">
            <p>Email: {user.email}</p>
            <p>Role: {user.role}</p>
            <p>
              Account status:{' '}
              {user.is_active ? 'Active' : 'Inactive'}
            </p>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            onClick={handleLogout}
            className="mt-8 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-medium hover:bg-red-500"
          >
            Logout
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <div className="mb-8">
          <p className="text-sm font-medium text-blue-400">
            Point of Sale Management System
          </p>
          <h1 className="mt-3 text-3xl font-semibold">Sign in</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in to access your account.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
              placeholder="Enter your password"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 font-medium hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  )
}
