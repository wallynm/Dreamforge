import { useState, useEffect, useCallback } from "react"
import { logout, checkSession } from "./auth"
import LoginScreen from "./LoginScreen"

const API = import.meta.env.VITE_API_URL ?? "/api"

interface Asset {
  id: string
  name: string
  project: string
  description: string
  native_key: string
  preview_key: string
  width: number
  height: number
  palette: string | null
  created_at: string
}

// ── Asset Card ───────────────────────────────────────────────────────────────

function AssetCard({ asset, onDelete }: { asset: Asset; onDelete: (id: string) => void }) {
  const previewUrl = `${API}/file/${encodeURIComponent(asset.preview_key)}`
  const nativeUrl  = `${API}/file/${encodeURIComponent(asset.native_key)}`
  const date = new Date(asset.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })

  return (
    <div className="bg-zinc-900 border border-zinc-800 overflow-hidden hover:border-violet-500/40 transition-all duration-200">
      <div className="relative bg-zinc-950 h-32 flex items-center justify-center border-b border-zinc-800">
        <div className="absolute inset-0 opacity-20" style={{
          backgroundImage: "linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px)",
          backgroundSize: "8px 8px",
        }} />
        <img src={previewUrl} alt={asset.name}
          className="pixel relative z-10 max-h-24 max-w-full object-contain drop-shadow-lg" />
      </div>

      <div className="p-3 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-1">
          <span className="text-sm font-medium text-white truncate">{asset.name}</span>
          <span className="text-[11px] text-zinc-600 font-mono shrink-0">{asset.width}×{asset.height}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-violet-400 border border-violet-500/20 bg-violet-500/10 font-mono px-1.5 py-0.5 truncate">
            {asset.project}
          </span>
          <span className="text-[11px] text-zinc-600 shrink-0">{date}</span>
        </div>
        <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">{asset.description}</p>

        <div className="flex gap-1.5 mt-1">
          <a href={nativeUrl} download={`${asset.name}.png`}
            className="flex-1 text-center text-xs py-1.5 bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/20 hover:border-violet-500/40 transition-all font-medium">
            Download
          </a>
          <button onClick={() => onDelete(asset.id)}
            className="text-xs py-1.5 px-2.5 border border-zinc-800 text-zinc-500 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/5 transition-all">
            ✕
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Generate Form ────────────────────────────────────────────────────────────

const inputCls = "w-full bg-zinc-800 border border-zinc-700 text-white text-sm placeholder-zinc-600 px-3 py-2.5 focus:outline-none focus:border-violet-500 transition-colors"
const labelCls = "text-[11px] font-mono text-zinc-500 uppercase tracking-widest"

function GenerateForm({ onGenerated }: { onGenerated: () => void }) {
  const [form, setForm] = useState({
    description: "",
    name: "",
    project: "merchants-of-vercel",
    width: 128,
    height: 96,
    palette: "merchants-of-vercel",
    styleHints: "",
    preset: "character",
  })
  const [angles, setAngles]             = useState(1)
  const [mode, setMode]                 = useState<"seed" | "reference">("seed")
  const [seed, setSeed]                 = useState("")
  const [promptStrength, setPromptStr]  = useState(0.6)

  const presetOptions = [
    { id: "character", label: "Personagem / Sprite" },
    { id: "item",      label: "Item / Objeto" },
    { id: "tile",      label: "Tile / Terreno" },
    { id: "building",  label: "Cenário / Building" },
  ]
  const [loading, setLoading]           = useState(false)
  const [error, setError]               = useState("")
  const [success, setSuccess]           = useState("")

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [key]: e.target.type === "number" ? Number(e.target.value) : e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    setSuccess("")

    try {
      if (angles === 1) {
        const res = await fetch(`${API}/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ ...form, seed: seed ? Number(seed) : undefined, preset: form.preset }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? "Erro desconhecido")
        setSuccess(`✓ ${data.name} gerado`)
      } else {
        const res = await fetch(`${API}/generate-batch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            ...form,
            angles,
            mode,
            seed: seed ? Number(seed) : undefined,
            promptStrength: mode === "reference" ? promptStrength : undefined,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? "Erro desconhecido")
        setSuccess(`✓ ${data.count} assets gerados (seed: ${data.seed}, modo: ${data.mode})`)
      }
      setForm(f => ({ ...f, description: "", name: "" }))
      onGenerated()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erro ao gerar")
    } finally {
      setLoading(false)
    }
  }

  const ANGLE_SUFFIXES: Record<number, string[]> = {
    2: ["_s", "_n"],
    4: ["_s", "_w", "_n", "_e"],
    8: ["_s", "_sw", "_w", "_nw", "_n", "_ne", "_e", "_se"],
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* Preset */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Tipo de asset</label>
        <div className="grid grid-cols-2 gap-2">
          {presetOptions.map(p => (
            <button key={p.id} type="button"
              onClick={() => setForm(f => ({ ...f, preset: p.id }))}
              className={`py-2 px-2 text-xs font-mono border transition-colors ${
                form.preset === p.id
                  ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                  : "bg-zinc-800 text-zinc-500 border-zinc-700 hover:border-zinc-500 hover:text-zinc-300"
              }`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Descrição <span className="normal-case text-zinc-600">(só o que é — o preset cuida do resto)</span></label>
        <textarea value={form.description} onChange={set("description")}
          placeholder={form.preset === "character" ? "medieval merchant cart with horse and hooded driver"
            : form.preset === "item" ? "iron sword with leather grip and ruby pommel"
            : form.preset === "tile" ? "cobblestone road with moss between stones"
            : "medieval tavern with wooden sign and chimney smoke"}
          rows={3} required className={`${inputCls} resize-none`} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Nome</label>
          <input value={form.name} onChange={set("name")} placeholder="merchant_cart" required className={inputCls} />
        </div>
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Projeto</label>
          <input value={form.project} onChange={set("project")} placeholder="merchants-of-vercel" required className={inputCls} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Largura px</label>
          <input type="number" value={form.width} onChange={set("width")} min={8} max={256} className={inputCls} />
        </div>
        <div className="flex flex-col gap-2">
          <label className={labelCls}>Altura px</label>
          <input type="number" value={form.height} onChange={set("height")} min={8} max={256} className={inputCls} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className={labelCls}>Style hints <span className="normal-case text-zinc-600">(opcional)</span></label>
        <input value={form.styleHints} onChange={set("styleHints")} placeholder="warm colors, fantasy, medieval..." className={inputCls} />
      </div>

      {/* Ângulos */}
      <div className="flex flex-col gap-2">
        <label className={labelCls}>Ângulos</label>
        <div className="flex gap-2">
          {[1, 2, 4, 8].map(n => (
            <button key={n} type="button" onClick={() => setAngles(n)}
              className={`flex-1 py-2 text-xs font-mono border transition-colors ${
                angles === n
                  ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                  : "bg-zinc-800 text-zinc-500 border-zinc-700 hover:border-zinc-500 hover:text-zinc-300"
              }`}>
              {n === 1 ? "1" : n === 2 ? "2 — F/T" : n === 4 ? "4 — N/S/L/O" : "8"}
            </button>
          ))}
        </div>
        {angles > 1 && (
          <p className="text-[11px] text-zinc-600 font-mono">
            {(ANGLE_SUFFIXES[angles] ?? []).map(s => (form.name || "nome") + s).join(", ")}
          </p>
        )}
      </div>

      {/* Modo de consistência — só aparece com múltiplos ângulos */}
      {angles > 1 && (
        <>
          <div className="flex flex-col gap-2">
            <label className={labelCls}>Modo de consistência</label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode("seed")}
                className={`flex-1 py-2 text-xs font-mono border transition-colors ${
                  mode === "seed"
                    ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                    : "bg-zinc-800 text-zinc-500 border-zinc-700 hover:border-zinc-500 hover:text-zinc-300"
                }`}>
                Seed fixo
              </button>
              <button type="button" onClick={() => setMode("reference")}
                className={`flex-1 py-2 text-xs font-mono border transition-colors ${
                  mode === "reference"
                    ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                    : "bg-zinc-800 text-zinc-500 border-zinc-700 hover:border-zinc-500 hover:text-zinc-300"
                }`}>
                Referência img2img
              </button>
            </div>
            <p className="text-[11px] text-zinc-600 font-mono">
              {mode === "seed"
                ? "Mesmo seed para todos os ângulos — estilo similar, sem garantia de consistência"
                : "Frame 1 gera referência → demais ângulos usam img2img — maior consistência"}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label className={labelCls}>Seed <span className="normal-case text-zinc-600">(opcional, vazio = aleatório)</span></label>
            <input type="number" value={seed} onChange={e => setSeed(e.target.value)}
              placeholder="aleatório" className={inputCls} />
          </div>

          {mode === "reference" && (
            <div className="flex flex-col gap-2">
              <label className={labelCls}>Prompt strength <span className="normal-case text-zinc-600">({promptStrength})</span></label>
              <input type="range" min={0.1} max={0.9} step={0.05} value={promptStrength}
                onChange={e => setPromptStr(Number(e.target.value))}
                className="w-full accent-violet-500" />
              <div className="flex justify-between text-[10px] font-mono text-zinc-600">
                <span>0.1 — mais fiel</span>
                <span>0.9 — mais livre</span>
              </div>
            </div>
          )}
        </>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono px-3 py-2.5">✕ {error}</div>
      )}
      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono px-3 py-2.5">{success}</div>
      )}

      <button type="submit" disabled={loading}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            Gerando {angles} ângulos via Replicate...
          </span>
        ) : `Gerar ${angles > 1 ? `${angles} assets (${mode})` : "asset"}`}
      </button>

      {loading && <p className="text-center text-xs text-zinc-600 font-mono">~30s por ângulo · não feche a aba</p>}
    </form>
  )
}

// ── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null)
  const [assets, setAssets]     = useState<Asset[]>([])
  const [projects, setProjects] = useState<string[]>([])
  const [filter, setFilter]     = useState("")
  const [loading, setLoading]   = useState(true)

  useEffect(() => { checkSession().then(s => setLoggedIn(s.authenticated)) }, [])

  const handleLogout = async () => { await logout(); setLoggedIn(false) }

  const fetchAssets = useCallback(async () => {
    setLoading(true)
    try {
      const url = filter ? `${API}/assets?project=${encodeURIComponent(filter)}` : `${API}/assets`
      const [a, p] = await Promise.all([
        fetch(url, { credentials: "include" }).then(r => r.json()),
        fetch(`${API}/projects`, { credentials: "include" }).then(r => r.json()),
      ])
      setAssets(Array.isArray(a) ? a : [])
      setProjects(Array.isArray(p) ? p : [])
    } finally { setLoading(false) }
  }, [filter])

  useEffect(() => { if (loggedIn) fetchAssets() }, [loggedIn, fetchAssets])

  const handleDelete = async (id: string) => {
    if (!confirm("Remover asset?")) return
    await fetch(`${API}/assets/${encodeURIComponent(id)}`, { method: "DELETE", credentials: "include" })
    fetchAssets()
  }

  if (loggedIn === null) {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center">
        <span className="w-5 h-5 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
      </div>
    )
  }

  if (!loggedIn) return <LoginScreen onLogin={() => setLoggedIn(true)} />

  return (
    <div className="min-h-screen grid-bg">
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[600px] h-48 bg-violet-600/8 blur-3xl pointer-events-none" />

      <header className="border-b border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-sm">🎨</div>
            <span className="text-sm font-semibold text-white">Dreamforge</span>
            <span className="text-xs text-zinc-700 font-mono">/ journeystudios</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-zinc-600 font-mono">{assets.length} assets</span>
            <button onClick={handleLogout} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors font-mono">
              logout →
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-[360px_1fr] gap-8">

          <aside className="flex flex-col gap-4">
            <div className="bg-zinc-900/60 border border-zinc-800 p-5">
              <div className="flex items-center gap-2 mb-5 pb-4 border-b border-zinc-800">
                <div className="w-1.5 h-1.5 bg-violet-500 animate-pulse" />
                <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">Novo asset</span>
              </div>
              <GenerateForm onGenerated={fetchAssets} />
            </div>

            <div className="bg-zinc-900/40 border border-zinc-800/50 p-4">
              <p className="text-xs font-mono text-zinc-600 mb-3">stack</p>
              <div className="flex flex-col gap-2">
                {[
                  ["Vercel AI SDK", "image generation"],
                  ["Replicate SDXL", "pixel art model"],
                  ["Cloudflare Pages", "hosting + api"],
                  ["Cloudflare D1", "catalog database"],
                  ["Cloudflare R2", "asset storage"],
                ].map(([name, role]) => (
                  <div key={name} className="flex justify-between">
                    <span className="text-xs text-zinc-400 font-mono">{name}</span>
                    <span className="text-xs text-zinc-600">{role}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <main>
            <div className="flex gap-2 mb-6 flex-wrap">
              <button onClick={() => setFilter("")}
                className={`text-xs px-3 py-1.5 border font-mono transition-all ${filter === ""
                  ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                  : "bg-transparent text-zinc-500 border-zinc-800 hover:border-zinc-600 hover:text-zinc-300"}`}>
                todos · {assets.length}
              </button>
              {projects.map(p => (
                <button key={p} onClick={() => setFilter(p)}
                  className={`text-xs px-3 py-1.5 border font-mono transition-all ${filter === p
                    ? "bg-violet-600/20 text-violet-300 border-violet-500/40"
                    : "bg-transparent text-zinc-500 border-zinc-800 hover:border-zinc-600 hover:text-zinc-300"}`}>
                  {p}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="grid grid-cols-4 gap-4">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="bg-zinc-900 border border-zinc-800 h-56 animate-pulse" />
                ))}
              </div>
            ) : assets.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-72 text-center">
                <div className="w-16 h-16 bg-zinc-800/60 border border-zinc-700 flex items-center justify-center text-2xl mb-4">🖼</div>
                <p className="text-sm text-zinc-400">Nenhum asset ainda.</p>
                <p className="text-xs text-zinc-600 mt-1 font-mono">Gere o primeiro usando o formulário.</p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-4">
                {assets.map(asset => <AssetCard key={asset.id} asset={asset} onDelete={handleDelete} />)}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
