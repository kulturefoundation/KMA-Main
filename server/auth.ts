import crypto from "crypto"
import type { Request, Response, NextFunction } from "express"
import { isAdminRole, isEditorialRole, type UserRole } from "./domain/catalogue.ts"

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

export function readAuthSource(req: Request): { token: string | null; via: "bearer" | "cookie" | "none" } {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim()
    if (bearer) return { token: bearer, via: "bearer" }
  }
  const cookies = parseCookies(req)
  if (cookies[SESSION_COOKIE]) {
    return { token: cookies[SESSION_COOKIE], via: "cookie" }
  }
  return { token: null, via: "none" }
}

export function readSessionToken(req: Request): string | null {
  return readAuthSource(req).token
}

export function looksLikeJwt(token: string): boolean {
  const parts = token.split(".")
  return parts.length === 3 && parts.every((p) => p.length > 8)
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

export function hashOpaqueToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex")
}

export function hashSessionKey(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 16)
}

/**
 * Verifies CSRF protection for state-changing requests authenticated via cookies.
 * Requests authenticated via explicit Authorization: Bearer header are immune to
 * ambient cookie CSRF and pass through.
 */
export function verifyCookieMutationCsrf(params: {
  method: string
  authVia: "bearer" | "cookie" | "none"
  csrfHeader?: string | null
  expectedCsrfToken?: string | null
  originHeader?: string | null
  hostHeader?: string | null
  forwardedHostHeader?: string | null
  requestedWithHeader?: string | null
}): { allowed: boolean; reason?: string } {
  const upperMethod = params.method.toUpperCase()
  if (upperMethod === "GET" || upperMethod === "HEAD" || upperMethod === "OPTIONS") {
    return { allowed: true }
  }
  if (params.authVia !== "cookie") {
    return { allowed: true }
  }

  const provided = (params.csrfHeader || "").trim()
  const expected = (params.expectedCsrfToken || "").trim()
  if (provided && expected) {
    const a = Buffer.from(provided)
    const b = Buffer.from(expected)
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { allowed: true }
    }
  }

  const targetHost = ((params.forwardedHostHeader || params.hostHeader || "").split(",")[0] || "").trim().toLowerCase()
  const originRaw = (params.originHeader || "").trim()
  if (originRaw && targetHost) {
    try {
      const originHost = new URL(originRaw).host.toLowerCase()
      if (originHost === targetHost) {
        return { allowed: true }
      }
      return { allowed: false, reason: "Cross-origin cookie mutation blocked." }
    } catch {
      return { allowed: false, reason: "Invalid Origin header." }
    }
  }

  if ((params.requestedWithHeader || "").trim().length > 0) {
    return { allowed: true }
  }

  return { allowed: false, reason: "Missing or invalid CSRF token for cookie-authenticated request." }
}

export function buildUserPayload(params: {
  id: string
  email: string
  username: string
  role: UserRole
  avatarUrl?: string | null
}): SessionUser {
  const admin = isAdminRole(params.role)
  const editorial = isEditorialRole(params.role)
  const avatar = params.avatarUrl || "/default-sq2.jpg"
  return {
    id: params.id,
    email: params.email,
    username: params.username,
    name: params.username,
    display_name: params.username,
    role: params.role,
    // Public signups never receive upload, creator-publishing, or admin privileges.
    // Editors and archivists can manage the catalogue without receiving full admin privileges.
    is_creator: false,
    is_admin: admin,
    can_manage_catalogue: editorial,
    can_send_newsletter: false,
    can_sell_products: false,
    can_create_products: false,
    mastering_allowed: false,
    avatar_url: { small: avatar, medium: avatar, large: avatar, default: avatar },
    unread_messages_count: 0,
  }
}

export function createAuthMiddleware(
  getSessionUser: (req: Request) => Promise<SessionUser | null> | SessionUser | null
) {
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
      res.status(401).json({ error: "Editorial sign-in required." })
      return
    }
    if (!isEditorialRole(user.role)) {
      res.status(403).json({
        error: "Access denied. Only authorised KMA editorial staff can perform this action.",
      })
      return
    }
    ;(req as Request & { kmaUser?: SessionUser }).kmaUser = user
    next()
  }

  const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
    const user = await getSessionUser(req)
    if (!user) {
      res.status(401).json({ error: "Administrator sign-in required." })
      return
    }
    if (!isAdminRole(user.role)) {
      res.status(403).json({
        error: "Access denied. Only KMA owners or administrators can access this resource.",
      })
      return
    }
    ;(req as Request & { kmaUser?: SessionUser }).kmaUser = user
    next()
  }

  return { requireAuth, requireEditorial, requireAdmin }
}

export function getRequestUser(req: Request): SessionUser | null {
  return (req as Request & { kmaUser?: SessionUser }).kmaUser || null
}

