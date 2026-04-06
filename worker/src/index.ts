/**
 * Asset Manager — Cloudflare Worker
 *
 * Rotas públicas:
 *   POST /api/login            → valida senha → retorna JWT
 *
 * Rotas protegidas (requerem Authorization: Bearer <token>):
 *   POST /api/generate        → gera asset via Replicate + processa + salva R2 + D1
 *   GET  /api/assets          → lista assets (query: ?project=xxx)
 *   GET  /api/assets/:id      → busca asset por ID
 *   DELETE /api/assets/:id   → remove asset
 *   GET  /api/projects        → lista projetos distintos
 *   GET  /api/file/:key       → serve arquivo do R2
 *   GET  /api/palettes        → lista paletas disponíveis
 */

import { generatePixelArt } from "./lib/replicate"
import { processImage, PALETTES } from "./lib/processor"
import { insertAsset, listAssets, listProjects, getAsset, deleteAsset, getUserByEmail } from "./lib/db"
import { createToken, verifyToken, extractToken, unauthorized, verifyPassword } from "./lib/auth"

export interface Env {
  DB: D1Database
  BUCKET: R2Bucket
  REPLICATE_API_TOKEN: string
  JWT_SECRET: string
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  })
}

function err(message: string, status = 400) {
  return json({ error: message }, status)
}

function cors() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    if (request.method === "OPTIONS") return cors()

    // ── POST /api/login (pública) ────────────────────────────────────────
    if (request.method === "POST" && path === "/api/login") {
      const { email, password } = await request.json() as { email?: string; password?: string }
      if (!email || !password) return err("Email e senha são obrigatórios", 400)

      const user = await getUserByEmail(env.DB, email)
      if (!user) return json({ error: "Credenciais inválidas" }, 401)

      const valid = await verifyPassword(password, user.password_hash, user.password_salt)
      if (!valid) return json({ error: "Credenciais inválidas" }, 401)

      const token = await createToken(env.JWT_SECRET, user.id, user.email)
      return json({ token, email: user.email })
    }

    // ── Auth guard — todas as rotas abaixo requerem JWT válido ────────────
    const token = extractToken(request)
    if (!token || !(await verifyToken(token, env.JWT_SECRET))) {
      return unauthorized()
    }

    // ── POST /api/generate ───────────────────────────────────────────────
    if (request.method === "POST" && path === "/api/generate") {
      const body = await request.json() as {
        description: string
        name: string
        project: string
        width?: number
        height?: number
        palette?: string
        styleHints?: string
      }

      const { description, name, project } = body
      if (!description || !name || !project) {
        return err("description, name e project são obrigatórios")
      }

      const width  = body.width  ?? 64
      const height = body.height ?? 48
      const palette = body.palette ?? "merchants-of-vercel"

      try {
        // 1. Gera via Vercel AI SDK + Replicate
        const rawBytes = await generatePixelArt({
          description,
          width,
          height,
          styleHints: body.styleHints,
          token: env.REPLICATE_API_TOKEN,
        })

        // 2. Processa (resize + quantize)
        const { nativePng, previewPng } = await processImage(
          rawBytes, width, height, palette,
        )

        // 4. Salva no R2
        const nativeKey  = `${project}/${name}.png`
        const previewKey = `${project}/${name}_preview.png`

        await env.BUCKET.put(nativeKey,  nativePng,  { httpMetadata: { contentType: "image/png" } })
        await env.BUCKET.put(previewKey, previewPng, { httpMetadata: { contentType: "image/png" } })

        // 5. Salva no D1
        const id = `${project}/${name}`
        await insertAsset(env.DB, {
          id, name, project, description,
          prompt: description,
          native_key: nativeKey,
          preview_key: previewKey,
          width, height,
          palette,
        })

        return json({ id, name, project, width, height, native_key: nativeKey, preview_key: previewKey })

      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e)
        return err(`Erro ao gerar asset: ${msg}`, 500)
      }
    }

    // ── GET /api/assets ──────────────────────────────────────────────────
    if (request.method === "GET" && path === "/api/assets") {
      const project = url.searchParams.get("project") ?? undefined
      const assets = await listAssets(env.DB, project)
      return json(assets)
    }

    // ── GET /api/projects ────────────────────────────────────────────────
    if (request.method === "GET" && path === "/api/projects") {
      const projects = await listProjects(env.DB)
      return json(projects)
    }

    // ── GET /api/assets/:id ──────────────────────────────────────────────
    if (request.method === "GET" && path.startsWith("/api/assets/")) {
      const id = decodeURIComponent(path.replace("/api/assets/", ""))
      const asset = await getAsset(env.DB, id)
      if (!asset) return err("Asset não encontrado", 404)
      return json(asset)
    }

    // ── DELETE /api/assets/:id ───────────────────────────────────────────
    if (request.method === "DELETE" && path.startsWith("/api/assets/")) {
      const id = decodeURIComponent(path.replace("/api/assets/", ""))
      const asset = await getAsset(env.DB, id)
      if (!asset) return err("Asset não encontrado", 404)
      await env.BUCKET.delete(asset.native_key)
      await env.BUCKET.delete(asset.preview_key)
      await deleteAsset(env.DB, id)
      return json({ deleted: id })
    }

    // ── GET /api/file/:key ───────────────────────────────────────────────
    if (request.method === "GET" && path.startsWith("/api/file/")) {
      const key = decodeURIComponent(path.replace("/api/file/", ""))
      const obj = await env.BUCKET.get(key)
      if (!obj) return err("Arquivo não encontrado", 404)
      return new Response(obj.body, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000",
          "Access-Control-Allow-Origin": "*",
        },
      })
    }

    // ── GET /api/palettes ────────────────────────────────────────────────
    if (request.method === "GET" && path === "/api/palettes") {
      return json(Object.keys(PALETTES))
    }

    return err("Not found", 404)
  },
}
