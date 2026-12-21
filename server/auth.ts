import crypto from "crypto"
import type { Request, Response, NextFunction } from "express"
import { isEditorialRole, type UserRole } from "./domain/catalogue.ts"

export interface SessionUser {
  id: string
  email: string
  username: string
  name: string
  display_name: string
  role: UserRole
  is_creator: boolean
  is_admin: boolean
  can_manage_catalogue: boolean
  can_send_newsletter: boolean
  can_sell_products: boolean
  can_create_products: boolean
  mastering_allowed: boolean
  avatar_url: { small: string; medium: string; large: string; default: string }
  unread_messages_count: number
}

const SESSION_COOKIE = "kma_session"

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex")
  const derived = crypto.scryptSync(password, salt, 64).toString("hex")
  return `scrypt:${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash.startsWith("scrypt:")) return false
  const parts = storedHash.split(":")
  if (parts.length !== 3) return false
  const [, salt, originalHex] = parts
  const derived = crypto.scryptSync(password, salt, 64)
  const original = Buffer.from(originalHex, "hex")
  if (derived.length !== original.length) return false
  return crypto.timingSafeEqual(derived, original)
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie
  if (!header) return {}
  return header.split(";").reduce<Record<string, string>>((acc, part) => {
    const idx = part.indexOf("=")
    if (idx === -1) return acc
    const key = part.slice(0, idx).trim()
    const val = decodeURIComponent(part.slice(idx + 1).trim())
    acc[key] = val
    return acc
  }, {})
}

export function readSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim()
    if (bearer) return bearer
  }
  const cookies = parseCookies(req)
  return cookies[SESSION_COOKIE] || null
}

export function setSessionCookie(res: Response, token: string, secure = false): void {
  const attrs = secure
    ? "Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=604800"
    : "Path=/; HttpOnly; SameSite=Lax; Max-Age=604800"
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${attrs}`)
}

export function clearSessionCookie(res: Response, secure = false): void {
  const attrs = secure
    ? "Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=0"
    : "Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; ${attrs}`)
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(24).toString("hex")
}

export function hashSessionKey(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 16)
}

export function buildUserPayload(params: {
  id: string
  email: string
  username: string
  role: UserRole
  avatarUrl?: string | null
}): SessionUser {
  const editorial = isEditorialRole(params.role)
  const avatar = params.avatarUrl || "/default-sq2.jpg"
  return {
    id: params.id,
    email: params.email,
    username: params.username,
    name: params.username,
    display_name: params.username,
    role: params.role,
    // Public signups never receive upload, creator-publishing, or admin privileges
    is_creator: false,
    is_admin: editorial,
    can_manage_catalogue: editorial,
    can_send_newsletter: false,
    can_sell_products: false,
    can_create_products: false,
    mastering_allowed: false,
    avatar_url: { small: avatar, medium: avatar, large: avatar, default: avatar },
    unread_messages_count: 0,
  }
}

export function createAuthMiddleware(getSessionUser: (req: Request) => Promise<SessionUser | null> | SessionUser | null) {
  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    const user = await getSessionUser(req)
    if (!user) {
      res.status(401).json({ error: "Authentication required." })
      return
    }
    ;(req as Request & { kmaUser?: SessionUser }).kmaUser = user
    next()
  }

  const requireEditorial = async (req: Request, res: Response, next: NextFunction) => {
    const user = await getSessionUser(req)
    if (!user) {
      res.status(401).json({ error: "Administrator sign-in required." })
      return
    }
    if (!isEditorialRole(user.role)) {
      res.status(403).json({
        error: "Access denied. Only authorised KMA editorial administrators can perform this action.",
      })
      return
    }
    ;(req as Request & { kmaUser?: SessionUser }).kmaUser = user
    next()
  }

  return { requireAuth, requireEditorial }
}

export function getRequestUser(req: Request): SessionUser | null {
  return (req as Request & { kmaUser?: SessionUser }).kmaUser || null
}
