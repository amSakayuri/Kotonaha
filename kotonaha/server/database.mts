import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../build/generated/prisma/client.mjs";

export function createDatabase(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export type Database = ReturnType<typeof createDatabase>;
