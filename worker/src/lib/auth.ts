/**
 * Auth via PBKDF2 (Web Crypto nativa) + JWT HS256.
 * Zero dependências externas.
 */

// ── Password hashing ───────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await pbkdf2(password, salt)
  return {
    hash: toHex(hash),
    salt: toHex(salt),
  }
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const saltBytes = fromHex(salt)
  const computed  = await pbkdf2(password, saltBytes)
  return toHex(computed) === hash
}

async function pbkdf2(password: string, salt: Uint8Array): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )
  return crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 },
    key,
    256,
  )
}

// ── JWT HS256 ──────────────────────────────────────────────────────────────

const ALG = { name: "HMAC", hash: "SHA-256" }
const EXPIRY_HOURS = 72

export async function createToken(secret: string, userId: string, email: string): Promise<string> {
  const header  = b64url(enc(JSON.stringify({ alg: "HS256", typ: "JWT" })))
  const payload = b64url(enc(JSON.stringify({
    sub: userId,
    email,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + EXPIRY_HOURS * 3600,
  })))
  const key = await hmacKey(secret)
  const sig = await crypto.subtle.sign(ALG, key, enc(`${header}.${payload}`))
  return `${header}.${payload}.${b64url(sig)}`
}

export async function verifyToken(token: string, secret: string): Promise<{ sub: string; email: string } | null> {
  try {
    const [header, payload, sigStr] = token.split(".")
    if (!header || !payload || !sigStr) return null
    const key = await hmacKey(secret)
    const valid = await crypto.subtle.verify(ALG, key, dec(sigStr), enc(`${header}.${payload}`))
    if (!valid) return null
    const data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")))
    if (data.exp < Math.floor(Date.now() / 1000)) return null
    return { sub: data.sub, email: data.email }
  } catch {
    return null
  }
}

export function extractToken(request: Request): string | null {
  const auth = request.headers.get("Authorization") ?? ""
  return auth.startsWith("Bearer ") ? auth.slice(7) : null
}

export function unauthorized(message = "Não autorizado"): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  })
}

// ── Helpers ────────────────────────────────────────────────────────────────

function enc(s: string): Uint8Array { return new TextEncoder().encode(s) }
function b64url(buf: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "")
}
function dec(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - s.length % 4)
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad), c => c.charCodeAt(0))
}
function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("")
}
function fromHex(hex: string): Uint8Array {
  return new Uint8Array(hex.match(/.{2}/g)!.map(b => parseInt(b, 16)))
}
async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc(secret), ALG, false, ["sign", "verify"])
}
