/**
 * Cloudflare Pages Function — handles all /api/* routes.
 * Same domain as frontend → cookies work natively.
 */

import { generatePixelArt, PRESETS } from "../../../worker/src/lib/replicate"
import { processImage, PALETTES } from "../../../worker/src/lib/processor"
import { insertAsset, listAssets, listProjects, getAsset, deleteAsset, getUserByEmail } from "../../../worker/src/lib/db"
import { createToken, verifyToken, verifyPassword } from "../../../worker/src/lib/auth"

interface Env {
  DB: D1Database
  BUCKET: R2Bucket
  REPLICATE_API_TOKEN: string
  JWT_SECRET: string
}

const ANGLES_2 = [
  { suffix: "_s",  hint: "facing south, front view" },
  { suffix: "_n",  hint: "facing north, back view" },
]
const ANGLES_4 = [
  { suffix: "_s",  hint: "facing south, front view" },
  { suffix: "_w",  hint: "facing west, left side view" },
  { suffix: "_n",  hint: "facing north, back view" },
  { suffix: "_e",  hint: "facing east, right side view" },
]
const ANGLES_8 = [
  { suffix: "_s",  hint: "facing south, front view" },
  { suffix: "_sw", hint: "facing southwest, front-left diagonal view" },
  { suffix: "_w",  hint: "facing west, left side view" },
  { suffix: "_nw", hint: "facing northwest, back-left diagonal view" },
  { suffix: "_n",  hint: "facing north, back view" },
  { suffix: "_ne", hint: "facing northeast, back-right diagonal view" },
  { suffix: "_e",  hint: "facing east, right side view" },
  { suffix: "_se", hint: "facing southeast, front-right diagonal view" },
]

const COOKIE_NAME = "am_session"
const COOKIE_OPTS = "HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=259200"

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  })
}

function err(message: string, status = 400) {
  return json({ error: message }, status)
}

function getTokenFromCookie(request: Request): string | null {
  const cookie = request.headers.get("Cookie") ?? ""
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`))
  return match?.[1] ?? null
}

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  const url  = new URL(request.url)
  const path = "/" + (params.route as string[] ?? []).join("/")

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 })
  }

  // ── POST /login ──────────────────────────────────────────────────────────
  if (request.method === "POST" && path === "/login") {
    const { email, password } = await request.json() as { email?: string; password?: string }
    if (!email || !password) return err("Email e senha são obrigatórios")

    const user = await getUserByEmail(env.DB, email)
    if (!user) return json({ error: "Credenciais inválidas" }, 401)

    const valid = await verifyPassword(password, user.password_hash, user.password_salt)
    if (!valid) return json({ error: "Credenciais inválidas" }, 401)

    const token = await createToken(env.JWT_SECRET, user.id, user.email)
    return json({ ok: true, email: user.email }, 200, {
      "Set-Cookie": `${COOKIE_NAME}=${token}; ${COOKIE_OPTS}`,
    })
  }

  // ── POST /logout ─────────────────────────────────────────────────────────
  if (request.method === "POST" && path === "/logout") {
    return json({ ok: true }, 200, {
      "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
    })
  }

  // ── GET /me (verifica sessão) ─────────────────────────────────────────────
  if (request.method === "GET" && path === "/me") {
    const token = getTokenFromCookie(request)
    if (!token) return json({ authenticated: false }, 401)
    const payload = await verifyToken(token, env.JWT_SECRET)
    if (!payload) return json({ authenticated: false }, 401)
    return json({ authenticated: true, email: payload.email })
  }

  // ── Auth guard ────────────────────────────────────────────────────────────
  const token = getTokenFromCookie(request)
  const payload = token ? await verifyToken(token, env.JWT_SECRET) : null
  if (!payload) return json({ error: "Não autorizado" }, 401)

  // ── GET /assets ──────────────────────────────────────────────────────────
  if (request.method === "GET" && path === "/assets") {
    const project = url.searchParams.get("project") ?? undefined
    return json(await listAssets(env.DB, project))
  }

  // ── GET /projects ─────────────────────────────────────────────────────────
  if (request.method === "GET" && path === "/projects") {
    return json(await listProjects(env.DB))
  }

  // ── GET /palettes ─────────────────────────────────────────────────────────
  if (request.method === "GET" && path === "/palettes") {
    return json(Object.keys(PALETTES))
  }

  // ── GET /presets ─────────────────────────────────────────────────────────
  if (request.method === "GET" && path === "/presets") {
    return json(Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label })))
  }

  // ── GET /assets/:id ──────────────────────────────────────────────────────
  if (request.method === "GET" && path.startsWith("/assets/")) {
    const id = decodeURIComponent(path.replace("/assets/", ""))
    const asset = await getAsset(env.DB, id)
    return asset ? json(asset) : err("Asset não encontrado", 404)
  }

  // ── DELETE /assets/:id ────────────────────────────────────────────────────
  if (request.method === "DELETE" && path.startsWith("/assets/")) {
    const id = decodeURIComponent(path.replace("/assets/", ""))
    const asset = await getAsset(env.DB, id)
    if (!asset) return err("Asset não encontrado", 404)
    await env.BUCKET.delete(asset.native_key)
    await env.BUCKET.delete(asset.preview_key)
    await deleteAsset(env.DB, id)
    return json({ deleted: id })
  }

  // ── GET /file/:key ────────────────────────────────────────────────────────
  if (request.method === "GET" && path.startsWith("/file/")) {
    const key = decodeURIComponent(path.replace("/file/", ""))
    const obj = await env.BUCKET.get(key)
    if (!obj) return err("Arquivo não encontrado", 404)
    return new Response(obj.body, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000",
      },
    })
  }

  // ── POST /generate ────────────────────────────────────────────────────────
  if (request.method === "POST" && path === "/generate") {
    const body = await request.json() as {
      description: string; name: string; project: string
      width?: number; height?: number; palette?: string; styleHints?: string; seed?: number; preset?: string
    }
    const { description, name, project } = body
    if (!description || !name || !project) return err("description, name e project são obrigatórios")

    const width   = body.width   ?? 64
    const height  = body.height  ?? 48
    const palette = body.palette ?? "merchants-of-vercel"

    try {
      const rawBytes = await generatePixelArt({ description, width, height, styleHints: body.styleHints, seed: body.seed, preset: body.preset, token: env.REPLICATE_API_TOKEN })
      const { nativePng, previewPng } = await processImage(rawBytes, width, height, palette)

      const nativeKey  = `${project}/${name}.png`
      const previewKey = `${project}/${name}_preview.png`

      await env.BUCKET.put(nativeKey,  nativePng,  { httpMetadata: { contentType: "image/png" } })
      await env.BUCKET.put(previewKey, previewPng, { httpMetadata: { contentType: "image/png" } })

      const id = `${project}/${name}`
      await insertAsset(env.DB, { id, name, project, description, prompt: description, native_key: nativeKey, preview_key: previewKey, width, height, palette })

      return json({ id, name, project, width, height, native_key: nativeKey, preview_key: previewKey })
    } catch (e: unknown) {
      return err(`Erro ao gerar: ${e instanceof Error ? e.message : String(e)}`, 500)
    }
  }

  // ── POST /generate-batch ──────────────────────────────────────────────────
  if (request.method === "POST" && path === "/generate-batch") {
    const body = await request.json() as {
      description: string; name: string; project: string
      width?: number; height?: number; palette?: string; styleHints?: string; preset?: string
      angles: 2 | 4 | 8
      mode: "seed" | "reference"
      seed?: number
      promptStrength?: number
    }
    const { description, name, project, mode } = body
    if (!description || !name || !project) return err("description, name e project são obrigatórios")
    if (body.angles !== 2 && body.angles !== 4 && body.angles !== 8) return err("angles deve ser 2, 4 ou 8")
    if (mode !== "seed" && mode !== "reference") return err("mode deve ser 'seed' ou 'reference'")

    const width   = body.width   ?? 64
    const height  = body.height  ?? 48
    const palette = body.palette ?? "merchants-of-vercel"
    const seed    = body.seed ?? Math.floor(Math.random() * 65536)

    const directions = body.angles === 2 ? ANGLES_2 : body.angles === 4 ? ANGLES_4 : ANGLES_8
    const results: { id: string; name: string; suffix: string }[] = []

    try {
      let referenceRawBytes: Uint8Array | undefined

      for (let i = 0; i < directions.length; i++) {
        const { suffix, hint } = directions[i]
        const assetName = name + suffix

        const isFirst = i === 0
        const useReference = mode === "reference" && !isFirst && referenceRawBytes

        const rawBytes = await generatePixelArt({
          description,
          width,
          height,
          styleHints: body.styleHints,
          angleHint: hint,
          preset: body.preset,
          token: env.REPLICATE_API_TOKEN,
          seed: mode === "seed" ? (seed + i) : (isFirst ? seed : undefined),
          referenceImage: useReference ? referenceRawBytes : undefined,
          promptStrength: useReference ? (body.promptStrength ?? 0.75) : undefined,
        })

        if (isFirst) referenceRawBytes = rawBytes

        const { nativePng, previewPng } = await processImage(rawBytes, width, height, palette)

        const nativeKey  = `${project}/${assetName}.png`
        const previewKey = `${project}/${assetName}_preview.png`

        await env.BUCKET.put(nativeKey,  nativePng,  { httpMetadata: { contentType: "image/png" } })
        await env.BUCKET.put(previewKey, previewPng, { httpMetadata: { contentType: "image/png" } })

        const id = `${project}/${assetName}`
        await insertAsset(env.DB, { id, name: assetName, project, description: `${description} (${hint})`, prompt: description, native_key: nativeKey, preview_key: previewKey, width, height, palette })

        results.push({ id, name: assetName, suffix })
      }

      return json({ ok: true, seed, mode, count: results.length, assets: results })
    } catch (e: unknown) {
      return err(`Erro ao gerar batch: ${e instanceof Error ? e.message : String(e)}`, 500)
    }
  }

  return err("Not found", 404)
}
