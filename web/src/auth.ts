const API = import.meta.env.VITE_API_URL ?? "/api"

export async function login(email: string, password: string): Promise<void> {
  const res = await fetch(`${API}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? "Erro ao autenticar")
}

export async function logout(): Promise<void> {
  await fetch(`${API}/logout`, { method: "POST", credentials: "include" })
}

export async function checkSession(): Promise<{ authenticated: boolean; email?: string }> {
  try {
    const res = await fetch(`${API}/me`, { credentials: "include" })
    return await res.json()
  } catch {
    return { authenticated: false }
  }
}
