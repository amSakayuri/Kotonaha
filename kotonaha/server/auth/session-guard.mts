import type { FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import type { AdminAuth } from "./better-auth.mjs";
import { AuthHttpError } from "./contract.mjs";

export function forwardCookies(headers: Headers, reply: FastifyReply) {
  const cookies = headers.getSetCookie();
  if (cookies.length) reply.header("set-cookie", cookies);
}

export function createAdminSessionGuard(auth: AdminAuth) {
  async function readSession(request: FastifyRequest, reply: FastifyReply) {
    const result = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    forwardCookies(result.headers, reply);
    return result.response;
  }

  async function readActiveAdmin(request: FastifyRequest, reply: FastifyReply) {
    const session = await readSession(request, reply);
    if (!session?.user.username || session.user.disabled) return null;
    return { session: session.session, admin: { id: session.user.id, username: session.user.username } };
  }

  async function readAdminSession(request: FastifyRequest, reply: FastifyReply) {
    const session = await readActiveAdmin(request, reply);
    if (!session) return null;
    return {
      admin: session.admin,
      expiresAt: session.session.expiresAt.toISOString(),
    };
  }

  async function requireAdminSession(request: FastifyRequest, reply: FastifyReply) {
    const session = await readAdminSession(request, reply);
    if (!session) throw new AuthHttpError(401, "UNAUTHENTICATED", "Administrator authentication required.");
    return session;
  }

  return { readSession, readActiveAdmin, readAdminSession, requireAdminSession };
}
