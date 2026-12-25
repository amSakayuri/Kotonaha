import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma } from "../../build/generated/prisma/client.mjs";
import type { Database } from "../database.mjs";
import { isValidPassword, isValidUsername, normalizeUsername } from "./credentials.mjs";

export class AdminSetupLockedError extends Error {
  constructor() {
    super("Administrator setup is locked. An administrator was already initialized or exists.");
  }
}

export async function ensureAdminSetupOpen(database: Database) {
  const initialized = await database.adminSetup.findUnique({ where: { id: 1 } });
  if (initialized || await database.user.count()) throw new AdminSetupLockedError();
}

export async function createInitialAdmin(database: Database, username: string, password: string) {
  if (!isValidUsername(username) || !isValidPassword(password)) {
    throw new Error("Invalid administrator username or password.");
  }
  await ensureAdminSetupOpen(database);
  const passwordHash = await hashPassword(password);
  const normalizedUsername = normalizeUsername(username);
  const id = randomUUID();
  try {
    return await database.$transaction(async (transaction) => {
      await transaction.adminSetup.create({ data: { id: 1 } });
      if (await transaction.user.count()) throw new AdminSetupLockedError();
      return transaction.user.create({
        data: {
          id,
          username: normalizedUsername,
          name: normalizedUsername,
          email: `${id}@admin.invalid`,
          accounts: {
            create: { id: randomUUID(), providerId: "credential", accountId: id, password: passwordHash },
          },
        },
        select: { id: true, username: true },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await ensureAdminSetupOpen(database);
    }
    throw error;
  }
}
