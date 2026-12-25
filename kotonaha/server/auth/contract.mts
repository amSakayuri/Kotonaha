import { Type } from "@fastify/type-provider-typebox";
import { maxPasswordLength, usernamePattern } from "./credentials.mjs";

export const trustedOriginHeaders = Type.Object({
  origin: Type.String({ description: "Browser origin from the configured allowlist." }),
});

export const loginBody = Type.Object({
  username: Type.String({ pattern: usernamePattern }),
  password: Type.String({ minLength: 1, maxLength: maxPasswordLength, format: "password" }),
}, { additionalProperties: false });

export const adminSession = Type.Object({
  admin: Type.Object({
    id: Type.String(),
    username: Type.String(),
  }),
  expiresAt: Type.String({ format: "date-time" }),
});

export const sessionStatus = Type.Union([
  Type.Object({ authenticated: Type.Literal(false) }),
  Type.Intersect([Type.Object({ authenticated: Type.Literal(true) }), adminSession]),
]);

export const logoutResponse = Type.Object({ success: Type.Literal(true) });

export const errorResponse = Type.Object({
  error: Type.Object({ code: Type.String(), message: Type.String() }),
});

export class AuthHttpError extends Error {
  constructor(readonly statusCode: number, readonly code: string, message: string) {
    super(message);
  }
}

export function invalidCredentials() {
  return new AuthHttpError(401, "INVALID_CREDENTIALS", "Invalid username or password.");
}
