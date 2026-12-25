import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { buildServer } from "../server/app.mjs";
import { readServerConfig } from "../server/config.mjs";

const app = await buildServer(readServerConfig({
  DATABASE_URL: "postgresql://localhost/kotonaha",
  BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
}));

try {
  await app.ready();
  await writeFile(new URL("../../docs/api/openapi.json", import.meta.url), JSON.stringify(app.swagger(), null, 2) + "\n");
} finally {
  await app.close();
}
