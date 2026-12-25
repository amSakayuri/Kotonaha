import "dotenv/config";
import { input, password as passwordPrompt } from "@inquirer/prompts";
import { AdminSetupLockedError, createInitialAdmin, ensureAdminSetupOpen } from "../server/auth/admin-setup.mjs";
import { isValidPassword, isValidUsername, maxPasswordLength } from "../server/auth/credentials.mjs";
import { readDatabaseUrl } from "../server/config.mjs";
import { createDatabase } from "../server/database.mjs";

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.argv.length !== 2) {
    console.error("Use an interactive terminal without arguments: pnpm admin:create");
    process.exitCode = 1;
    return;
  }

  const database = createDatabase(readDatabaseUrl());
  try {
    await ensureAdminSetupOpen(database);
    const username = await input({
      message: "Administrator username",
      validate: (value) => isValidUsername(value) || "Use 3–30 letters, digits, underscores or dots.",
    });
    const password = await passwordPrompt({
      message: "Administrator password",
      validate: (value) => isValidPassword(value) || `Enter 1–${maxPasswordLength} characters.`,
    });
    await passwordPrompt({
      message: "Confirm administrator password",
      validate: (value) => value === password || "Passwords do not match.",
    });
    const admin = await createInitialAdmin(database, username, password);
    console.info(`Administrator ${admin.username} created. Setup is locked.`);
  } finally {
    await database.$disconnect();
  }
}

try {
  await main();
} catch (error) {
  if (error instanceof AdminSetupLockedError) console.error(error.message);
  else if (error instanceof Error && error.name === "ExitPromptError") console.error("Administrator setup cancelled.");
  else console.error("Administrator setup failed. Check DATABASE_URL and apply the Prisma migrations.");
  process.exitCode = 1;
}
