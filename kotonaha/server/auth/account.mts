import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Database } from "../database.mjs";
import { pageQuery } from "../articles/contract.mjs";
import { pagination } from "../articles/service.mjs";
import type { AdminAuth } from "./better-auth.mjs";
import { AuthHttpError, errorResponse, loginBody, logoutResponse, trustedOriginHeaders } from "./contract.mjs";
import { maxPasswordLength } from "./credentials.mjs";
import { createAdminSessionGuard, forwardCookies } from "./session-guard.mjs";

const date = Type.String({ format: "date-time" });
const optionalText = Type.Union([Type.String(), Type.Null()]);
const device = { id: Type.String(), ipAddress: optionalText, userAgent: optionalText, createdAt: date };
const select = { id: true, ipAddress: true, userAgent: true, createdAt: true } as const;
const orderBy = [{ createdAt: "desc" }, { id: "desc" }] as const;
const errors = { 400: errorResponse, 401: errorResponse, 500: errorResponse };
const writeResponse = { 200: logoutResponse, ...errors, 403: errorResponse, 413: errorResponse, 415: errorResponse };
const unauthenticated = () => new AuthHttpError(401, "UNAUTHENTICATED", "Administrator authentication required.");

export async function recordLogin(database: Database, request: FastifyRequest, userId: string, sessionId?: string) {
  // Use Fastify's configured proxy chain, never a client-supplied forwarding header directly.
  const details = { ipAddress: request.ip, userAgent: request.headers["user-agent"]?.slice(0, 512) || null };
  await database.$transaction(async tx => {
    if (sessionId) {
      await tx.session.update({ where: { id: sessionId, userId }, data: details, select: { id: true } });
    }
    await tx.adminLogin.create({ data: { userId, success: Boolean(sessionId), ...details } });
    await tx.$executeRaw`
      DELETE FROM "AdminLogin" WHERE "id" IN (
        SELECT "id" FROM "AdminLogin" WHERE "userId" = ${userId}
        ORDER BY "createdAt" DESC, "id" DESC OFFSET 500
      )
    `;
  });
}

export function registerAccountRoutes(
  app: FastifyInstance, database: Database, auth: AdminAuth,
  authPost: (path: string, request: FastifyRequest, body?: object) => Promise<Response>,
) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const admin = { tags: ["Administrator authentication"], security: [{ adminSession: [] }] };
  const write = { ...admin, headers: trustedOriginHeaders };
  const { readActiveAdmin } = createAdminSessionGuard(auth);

  async function current(request: FastifyRequest, reply: FastifyReply) {
    const result = await readActiveAdmin(request, reply);
    if (!result) throw unauthenticated();
    return result.session;
  }

  async function execute(path: string, request: FastifyRequest, body?: object) {
    const response = await authPost(path, request, body);
    if (response.status === 401) throw unauthenticated();
    if (response.status === 403) throw new AuthHttpError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
    if (response.status === 400) throw new AuthHttpError(400, "INVALID_REQUEST", "Account update rejected.");
    if (!response.ok) throw new Error("Better Auth account operation failed.");
    return response;
  }

  server.post("/change-password", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      ...write, summary: "Change password and sign out all devices",
      body: Type.Object({
        currentPassword: loginBody.properties.password,
        newPassword: Type.String({ format: "password", minLength: 8, maxLength: maxPasswordLength }),
      }, { additionalProperties: false }),
      response: { ...writeResponse, 429: errorResponse },
    },
  }, async (request, reply) => {
    await current(request, reply);
    const { currentPassword, newPassword } = request.body;
    if (currentPassword.normalize("NFKC") === newPassword.normalize("NFKC")) {
      throw new AuthHttpError(400, "INVALID_REQUEST", "Choose a different password.");
    }
    // The Account trigger revokes every session atomically. Do not request a replacement session.
    await execute("/change-password", request, { currentPassword, newPassword, revokeOtherSessions: false });
    const response = await execute("/sign-out", request);
    forwardCookies(response.headers, reply);
    return { success: true as const };
  });

  server.get("/sessions", {
    schema: {
      ...admin, summary: "List active sessions for this administrator",
      response: {
        200: Type.Object({ items: Type.Array(Type.Object({ ...device, current: Type.Boolean(), expiresAt: date })) }),
        ...errors,
      },
    },
  }, async (request, reply) => {
    const session = await current(request, reply);
    const rows = await database.session.findMany({
      where: { userId: session.userId, expiresAt: { gt: new Date() } },
      select: { ...select, expiresAt: true }, orderBy: [...orderBy],
    });
    return { items: rows.map(row => ({
      ...row, current: row.id === session.id, createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(),
    })) };
  });

  server.delete("/sessions/:id", {
    schema: {
      ...write, summary: "Revoke one other active session",
      params: Type.Object({ id: Type.String({ minLength: 1, maxLength: 128, pattern: "^[a-zA-Z0-9_-]+$" }) }),
      response: { ...writeResponse, 404: errorResponse },
    },
  }, async (request, reply) => {
    const session = await current(request, reply);
    if (request.params.id === session.id) throw new AuthHttpError(400, "INVALID_REQUEST", "Use logout for this session.");
    const target = await database.session.findFirst({
      where: { id: request.params.id, userId: session.userId, expiresAt: { gt: new Date() } },
      select: { token: true },
    });
    if (!target) throw new AuthHttpError(404, "NOT_FOUND", "Session not found.");
    await execute("/revoke-session", request, { token: target.token });
    return { success: true as const };
  });

  server.post("/sessions/revoke-others", {
    schema: { ...write, summary: "Revoke all sessions except this one", response: writeResponse },
  }, async (request, reply) => {
    await current(request, reply);
    await execute("/revoke-other-sessions", request);
    return { success: true as const };
  });

  server.get("/login-history", {
    schema: {
      ...admin, summary: "List recent login results for this administrator", querystring: pageQuery,
      response: {
        200: Type.Object({
          items: Type.Array(Type.Object({ ...device, success: Type.Boolean() })),
          page: Type.Integer(), limit: Type.Integer(), total: Type.Integer(),
        }),
        ...errors,
      },
    },
  }, async (request, reply) => {
    const { userId } = await current(request, reply);
    const { page, limit, skip, take } = pagination(request.query);
    const [rows, total] = await database.$transaction([
      database.adminLogin.findMany({ where: { userId }, select: { ...select, success: true }, orderBy: [...orderBy], skip, take }),
      database.adminLogin.count({ where: { userId } }),
    ], { isolationLevel: "RepeatableRead" });
    return { items: rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })), page, limit, total };
  });
}
