import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins/username";
import { adminAuthPath, sessionCookie, sessionLifetimeSeconds, type ServerConfig } from "../config.mjs";
import type { Database } from "../database.mjs";
import { isValidUsername, maxPasswordLength, normalizeUsername } from "./credentials.mjs";

export function createAdminAuth(config: ServerConfig, database: Database) {
  return betterAuth({
    baseURL: config.baseOrigin,
    basePath: adminAuthPath,
    secret: config.secret,
    trustedOrigins: [...config.trustedOrigins],
    database: prismaAdapter(database, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: false,
      disableSignUp: true,
      minPasswordLength: 1,
      // Better Auth counts UTF-16 units. The public schemas cap Unicode code points.
      maxPasswordLength: maxPasswordLength * 2,
    },
    plugins: [username({
      displayUsername: false,
      usernameValidator: isValidUsername,
      usernameNormalization: normalizeUsername,
    })],
    user: {
      additionalFields: {
        disabled: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: sessionLifetimeSeconds,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: false },
    advanced: {
      useSecureCookies: config.secureCookies,
      cookies: { session_token: { name: sessionCookie } },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { disableIpTracking: true },
    },
    logger: { disabled: true },
  });
}

export type AdminAuth = ReturnType<typeof createAdminAuth>;
