/**
 * Script local para gerar hash PBKDF2 de uma senha e inserir usuário no D1.
 * Roda com: npx wrangler d1 execute asset-manager --command="..."
 *
 * Como o PBKDF2 requer Web Crypto (Worker), geramos o hash aqui via Node crypto.
 */

import crypto from "crypto"

const EMAIL    = "wally.nm@gmail.com"
const PASSWORD = process.argv[2]

if (!PASSWORD) {
  console.error("Uso: npx tsx scripts/create-user.ts <senha>")
  process.exit(1)
}

const salt = crypto.randomBytes(16)
const hash = crypto.pbkdf2Sync(PASSWORD, salt, 100_000, 32, "sha256")
const id   = crypto.randomUUID()

const saltHex = salt.toString("hex")
const hashHex = hash.toString("hex")

console.log(`\nInsira este SQL no D1:\n`)
console.log(
  `INSERT INTO users (id, email, password_hash, password_salt) VALUES ('${id}', '${EMAIL}', '${hashHex}', '${saltHex}');`
)
console.log(`\nEmail : ${EMAIL}`)
console.log(`Senha : ${PASSWORD}`)
