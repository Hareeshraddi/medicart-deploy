import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { PublicUser, RoleSlug, Session, User } from "@/types/domain";
import {
  ROLE_META,
  SESSION_COOKIE_NAME,
  SESSION_REMEMBER_DAYS,
  SESSION_TTL_HOURS,
} from "@/lib/constants";
import { repos } from "@/server/repositories";
import { generateToken, sha256Hex } from "./crypto";

export function toPublicUser(user: User): PublicUser {
  const {
    passwordHash: _pw,
    resetTokenHash: _rt,
    resetTokenExpiresAt: _re,
    ...rest
  } = user;
  void _pw;
  void _rt;
  void _re;
  return rest;
}

export async function createSession(params: {
  userId: string;
  rememberMe: boolean;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ session: Session; rawToken: string }> {
  const rawToken = generateToken(32);
  const tokenHash = sha256Hex(rawToken);
  const ttlMs = params.rememberMe
    ? SESSION_REMEMBER_DAYS * 24 * 60 * 60 * 1000
    : SESSION_TTL_HOURS * 60 * 60 * 1000;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

  const session = await repos.sessions.create({
    userId: params.userId,
    tokenHash,
    expiresAt,
    rememberMe: params.rememberMe,
    userAgent: params.userAgent,
    ipAddress: params.ipAddress,
    revokedAt: null,
    lastActiveAt: now.toISOString(),
  });

  return { session, rawToken };
}

export function attachSessionCookie(
  res: NextResponse,
  rawToken: string,
  rememberMe: boolean
): void {
  const maxAge = rememberMe
    ? SESSION_REMEMBER_DAYS * 24 * 60 * 60
    : SESSION_TTL_HOURS * 60 * 60;
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production" && process.env.MEDICART_HTTPS === "true",
    maxAge,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getAuthContext(req?: NextRequest): Promise<{
  user: PublicUser;
  session: Session;
} | null> {
  let rawToken: string | undefined;
  if (req) {
    rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const store = await cookies();
    rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  }
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const session = await repos.sessions.findOne(
    (s) => s.tokenHash === tokenHash && !s.revokedAt
  );
  if (!session) return null;

  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await repos.sessions.update(session.id, { revokedAt: new Date().toISOString() }).catch(() => {});
    return null;
  }

  const user = await repos.users.findById(session.userId);
  if (!user || user.status === "suspended") return null;

  return { user: toPublicUser(user), session };
}

export async function revokeSessionByToken(rawToken?: string): Promise<void> {
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  const session = await repos.sessions.findOne((s) => s.tokenHash === tokenHash);
  if (session && !session.revokedAt) {
    await repos.sessions.update(session.id, { revokedAt: new Date().toISOString() });
  }
}

export function hasRole(user: PublicUser | null, allowed: RoleSlug[]): boolean {
  if (!user) return false;
  return user.roles.some((r) => allowed.includes(r));
}

export function hasPermission(user: PublicUser | null, permission: string): boolean {
  if (!user) return false;
  return user.roles.some((r) => ROLE_META[r].permissions.includes(permission));
}

export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = req.headers.get("origin");
  if (!origin) return true; // Same-origin curl/server requests without Origin header
  try {
    const originHost = new URL(origin).host;
    const reqHost = req.headers.get("host");
    return !reqHost || originHost === reqHost;
  } catch {
    return false;
  }
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}
