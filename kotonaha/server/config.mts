import { BlockList, isIP } from "node:net";
import { isPublicWebUrl } from "./public-web-url.mjs";

export const adminAuthPath = "/api/v1/admin/auth";
export const sessionCookie = "kotonaha_admin.session_token";
export const sessionLifetimeSeconds = 8 * 60 * 60;

type Environment = Readonly<Record<string, string | undefined>>;

export function readDatabaseUrl(env: Environment = process.env) {
  const url = env.DATABASE_URL;
  if (!url || !/^postgres(?:ql)?:\/\//.test(url)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  return url;
}

function readOrigin(value: string, production: boolean) {
  const url = new URL(value);
  if (url.origin !== value || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("Authentication origins must contain only scheme, host and optional port.");
  }
  if (production && url.protocol !== "https:") {
    throw new Error("Authentication origins must use HTTPS in production.");
  }
  return url.origin;
}

function list(value: string | undefined) {
  return (value ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
}

function readOwnerAvatarUrl(value: string | undefined) {
  const avatarUrl = value?.trim();
  if (!avatarUrl) return null;
  if (isPublicWebUrl(avatarUrl)) return avatarUrl;
  throw new Error("BLOG_OWNER_AVATAR_URL must be a same-origin path or an HTTPS URL without credentials.");
}

function readIntroUpdatedAt(value: string | undefined) {
  const configured = value?.trim();
  if (!configured) return new Date(0).toISOString();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(configured) ||
      !Number.isFinite(Date.parse(configured))) {
    throw new Error("HOME_INTRO_UPDATED_AT must be an ISO 8601 date-time with a time zone.");
  }
  return new Date(configured).toISOString();
}

function readSearchConfig(env: Environment) {
  const url = env.MEILISEARCH_URL?.trim();
  if (!url) return null;
  const origin = readOrigin(url, false);
  const index = env.MEILISEARCH_INDEX?.trim() || "kotonaha_articles";
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(index)) throw new Error("MEILISEARCH_INDEX is invalid.");
  return { origin, index, apiKey: env.MEILISEARCH_API_KEY?.trim() };
}

function readTrustedProxies(value: string | undefined) {
  const proxies = list(value);
  const validator = new BlockList();
  for (const proxy of proxies) {
    const [address, length, ...extra] = proxy.split("/");
    const family = isIP(address);
    if (!family || extra.length || (length !== undefined && !/^\d+$/.test(length))) {
      throw new Error("API_TRUST_PROXY must be a list of IP addresses or CIDRs.");
    }
    const type = family === 4 ? "ipv4" : "ipv6";
    if (length === undefined) validator.addAddress(address, type);
    else validator.addSubnet(address, Number(length), type);
  }
  return proxies;
}

export function readServerConfig(env: Environment = process.env) {
  const production = env.NODE_ENV === "production";
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  }
  const mailSecret = env.SUBSCRIPTION_SECRET ?? secret;
  if (mailSecret.length < 32) {
    throw new Error("SUBSCRIPTION_SECRET must contain at least 32 characters.");
  }
  const port = Number(env.API_PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("API_PORT must be between 1 and 65535.");
  }
  const baseOrigin = readOrigin(env.BETTER_AUTH_URL ?? (production ? "" : `http://localhost:${port}`), production);
  const frontendOrigins = env.ADMIN_TRUSTED_ORIGINS
    ?? (production || env.NODE_ENV === "test" ? "" : "http://localhost:3000");
  const trustedOrigins = new Set([
    baseOrigin,
    ...list(frontendOrigins).map((origin) => readOrigin(origin, production)),
  ]);

  return {
    production,
    secret,
    baseOrigin,
    siteOrigin: readOrigin(env.PUBLIC_SITE_URL ?? baseOrigin, production),
    trustedOrigins,
    secureCookies: baseOrigin.startsWith("https:"),
    host: env.API_HOST ?? "127.0.0.1",
    port,
    trustedProxies: readTrustedProxies(env.API_TRUST_PROXY),
    databaseUrl: readDatabaseUrl(env),
    mailSecret,
    search: readSearchConfig(env),
    ownerAvatarUrl: readOwnerAvatarUrl(env.BLOG_OWNER_AVATAR_URL),
    introUpdatedAt: readIntroUpdatedAt(env.HOME_INTRO_UPDATED_AT),
    aboutMarkdown: env.ABOUT_MARKDOWN ?? "",
    home: {
      blogName: env.BLOG_NAME?.trim() || "Kotonaha",
      ownerName: env.BLOG_OWNER_NAME?.trim() ?? "",
      introductionMarkdown: env.HOME_INTRO_MARKDOWN ?? "",
    },
  };
}

export type ServerConfig = ReturnType<typeof readServerConfig>;
