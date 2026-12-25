import { hashPassword } from "better-auth/crypto";
import { fromNodeHeaders } from "better-auth/node";
import { type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { adminAuthPath, type ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import type { AdminAuth } from "./better-auth.mjs";
import {
  adminSession, AuthHttpError, errorResponse, invalidCredentials, loginBody,
  logoutResponse, sessionStatus, trustedOriginHeaders,
} from "./contract.mjs";
import { recordLogin, registerAccountRoutes } from "./account.mjs";
import { normalizeUsername } from "./credentials.mjs";
import { createAdminSessionGuard, forwardCookies } from "./session-guard.mjs";

export function registerAdminAuthRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  database: Database,
  auth: AdminAuth,
) {
  const server = app.withTypeProvider<TypeBoxTypeProvider>();
  const { readSession, readAdminSession, requireAdminSession } = createAdminSessionGuard(auth);
  const baseUrl = config.baseOrigin + adminAuthPath;
  const tags = ["Administrator authentication"];
  const cookieSecurity = [{ adminSession: [] }];

  server.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if ((request.method === "POST" || request.method === "DELETE") && !config.trustedOrigins.has(request.headers.origin ?? "")) {
      throw new AuthHttpError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
    }
  });

  function authPost(path: string, request: FastifyRequest, body?: object) {
    const headers = fromNodeHeaders(request.headers);
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    if (body) headers.set("content-type", "application/json");
    else headers.delete("content-type");
    return auth.handler(new Request(baseUrl + path, {
      method: "POST",
      headers,
      body: body && JSON.stringify(body),
    }));
  }

  registerAccountRoutes(app, database, auth, authPost);

  server.post("/login", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    schema: {
      tags, summary: "Sign in with administrator username and password",
      headers: trustedOriginHeaders,
      body: loginBody,
      response: {
        200: adminSession, 400: errorResponse, 401: errorResponse, 403: errorResponse,
        413: errorResponse, 415: errorResponse, 429: errorResponse, 500: errorResponse,
      },
    },
  }, async (request, reply) => {
    const { username, password } = request.body;
    const loginName = normalizeUsername(username);
    const account = await database.account.findFirst({
      where: { providerId: "credential", password: { not: null }, user: { username: loginName, disabled: false } },
      select: { user: { select: { id: true, authVersion: true } } },
    });
    if (!account) {
      await hashPassword(password);
      throw invalidCredentials();
    }

    const response = await authPost("/sign-in/username", request, { username: loginName, password });
    if (response.status === 401) {
      await recordLogin(database, request, account.user.id);
      throw invalidCredentials();
    }
    if (response.status === 403) throw new AuthHttpError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
    if (!response.ok) throw new Error(`Better Auth sign-in returned HTTP ${response.status}.`);

    const { token } = await response.json() as { token: string };
    const session = await (await auth.$context).internalAdapter.findSession(token);
    const currentUser = await database.user.findUnique({
      where: { id: account.user.id },
      select: { username: true, authVersion: true, disabled: true },
    });
    // A concurrent credential change can finish after verification but before Better Auth inserts the session.
    if (!session || session.user.id !== account.user.id || !currentUser ||
        currentUser.disabled || currentUser.authVersion !== account.user.authVersion) {
      await (await auth.$context).internalAdapter.deleteSession(token);
      throw invalidCredentials();
    }

    try {
      await recordLogin(database, request, account.user.id, session.session.id);
    } catch (error) {
      await (await auth.$context).internalAdapter.deleteSession(token);
      throw error;
    }
    forwardCookies(response.headers, reply);
    return {
      admin: { id: account.user.id, username: currentUser.username },
      expiresAt: session.session.expiresAt.toISOString(),
    };
  });

  server.post("/logout", {
    schema: {
      tags, summary: "Invalidate the current session and clear its cookie", security: [{}, ...cookieSecurity],
      headers: trustedOriginHeaders,
      response: { 200: logoutResponse, 400: errorResponse, 403: errorResponse, 413: errorResponse, 415: errorResponse, 500: errorResponse },
    },
  }, async (request, reply) => {
    const session = await readSession(request, reply);
    if (session) {
      // Better Auth sign-out clears the cookie even when its database delete fails.
      await (await auth.$context).internalAdapter.deleteSession(session.session.token);
    }
    const response = await authPost("/sign-out", request);
    if (!response.ok) throw new Error(`Better Auth sign-out returned HTTP ${response.status}.`);
    forwardCookies(response.headers, reply);
    return { success: true as const };
  });

  server.get("/me", {
    schema: {
      tags, summary: "Get the currently authenticated administrator", security: cookieSecurity,
      response: { 200: adminSession, 401: errorResponse, 500: errorResponse },
    },
  }, requireAdminSession);

  server.get("/session", {
    schema: {
      tags, summary: "Check whether the browser has an active administrator session", security: [{}, ...cookieSecurity],
      response: { 200: sessionStatus, 500: errorResponse },
    },
  }, async (request, reply) => {
    const session = await readAdminSession(request, reply);
    return session ? { authenticated: true as const, ...session } : { authenticated: false as const };
  });
}
