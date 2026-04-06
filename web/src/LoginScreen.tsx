import { useState } from "react"
import { login } from "./auth"

export default function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail]       = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      await login(email, password)
      onLogin()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erro ao autenticar")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen grid-bg flex items-center justify-center px-4">
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-violet-600/10 blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-violet-600/20 border border-violet-500/30 mb-4 glow-purple">
            <span className="text-2xl">🎨</span>
          </div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Dreamforge</h1>
          <p className="text-sm text-zinc-500 mt-1 font-mono">journeystudios / tools</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-zinc-900 border border-zinc-800 p-6 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoFocus
              className="bg-zinc-800 border border-zinc-700 text-white text-sm placeholder-zinc-600 px-3 py-2.5 w-full focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">Senha</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
              required
              className="bg-zinc-800 border border-zinc-700 text-white text-sm placeholder-zinc-600 px-3 py-2.5 w-full focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono px-3 py-2.5">
              ✕ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Autenticando...
              </span>
            ) : "Entrar"}
          </button>
        </form>

        <p className="text-center text-xs text-zinc-600 mt-4 font-mono">
          Cloudflare Pages · D1 · R2
        </p>
      </div>
    </div>
  )
}
