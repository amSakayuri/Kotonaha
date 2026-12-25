import { createHmac, timingSafeEqual } from "node:crypto";
import type { ArticleLanguage, SubscriptionCategory } from "../../build/generated/prisma/enums.mjs";
import type { ServerConfig } from "../config.mjs";

type Action = "confirm" | "unsubscribe";
const validitySeconds = 24 * 60 * 60;
const unsubscribeValiditySeconds = 365 * 24 * 60 * 60;
export const tokenPattern = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.[0-9]{1,12}\\.[A-Za-z0-9_-]{43}$";

export function rssLink(config: ServerConfig, language: ArticleLanguage, category?: SubscriptionCategory) {
  const path = category ? `rss/${category}` : "feed.xml";
  return `${config.siteOrigin}/api/v1/${path}?lang=${language}`;
}

export function articleLink(config: ServerConfig, category: SubscriptionCategory, id: string, language: ArticleLanguage) {
  const section = category === "technical" ? "posts" : "works";
  return `${config.siteOrigin}/${section}/${id}?lang=${language}`;
}

function signature(payload: string, action: Action, secret: string) {
  return createHmac("sha256", secret).update("kotonaha:subscription:" + action + ":" + payload).digest("base64url");
}

export function subscriptionLink(config: ServerConfig, linkId: string, action: Action) {
  const expiry = Math.floor(Date.now() / 1000) + (action === "confirm" ? validitySeconds : unsubscribeValiditySeconds);
  const payload = `${linkId}.${expiry}`;
  return `${config.siteOrigin}/api/v1/subscriptions/${action}?token=${payload}.${signature(payload, action, config.mailSecret)}`;
}

export function subscriptionLinkId(token: string, action: Action, secret: string) {
  const [id, expiry, signed] = token.split(".");
  if (Number(expiry) < Math.floor(Date.now() / 1000)) return null;
  const expected = signature(`${id}.${expiry}`, action, secret);
  return timingSafeEqual(Buffer.from(signed), Buffer.from(expected)) ? id : null;
}
