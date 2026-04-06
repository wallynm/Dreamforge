/**
 * Queries D1 — assets + users.
 */

// ── Assets ─────────────────────────────────────────────────────────────────

export interface Asset {
  id: string
  name: string
  project: string
  description: string
  prompt: string
  native_key: string
  preview_key: string
  width: number
  height: number
  palette: string | null
  created_at: string
}

export async function insertAsset(db: D1Database, asset: Omit<Asset, "created_at">): Promise<void> {
  await db.prepare(`
    INSERT INTO assets (id, name, project, description, prompt, native_key, preview_key, width, height, palette)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    asset.id, asset.name, asset.project, asset.description,
    asset.prompt, asset.native_key, asset.preview_key,
    asset.width, asset.height, asset.palette ?? null,
  ).run()
}

export async function listAssets(db: D1Database, project?: string): Promise<Asset[]> {
  if (project) {
    return (await db.prepare("SELECT * FROM assets WHERE project = ? ORDER BY created_at DESC").bind(project).all<Asset>()).results
  }
  return (await db.prepare("SELECT * FROM assets ORDER BY created_at DESC").all<Asset>()).results
}

export async function listProjects(db: D1Database): Promise<string[]> {
  return (await db.prepare("SELECT DISTINCT project FROM assets ORDER BY project").all<{ project: string }>())
    .results.map(r => r.project)
}

export async function getAsset(db: D1Database, id: string): Promise<Asset | null> {
  return (await db.prepare("SELECT * FROM assets WHERE id = ?").bind(id).first<Asset>()) ?? null
}

export async function deleteAsset(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM assets WHERE id = ?").bind(id).run()
}

// ── Users ──────────────────────────────────────────────────────────────────

export interface User {
  id: string
  email: string
  password_hash: string
  password_salt: string
  created_at: string
}

export async function createUser(
  db: D1Database,
  id: string,
  email: string,
  passwordHash: string,
  passwordSalt: string,
): Promise<void> {
  await db.prepare(
    "INSERT INTO users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)"
  ).bind(id, email.toLowerCase(), passwordHash, passwordSalt).run()
}

export async function getUserByEmail(db: D1Database, email: string): Promise<User | null> {
  return (await db.prepare("SELECT * FROM users WHERE email = ?").bind(email.toLowerCase()).first<User>()) ?? null
}
