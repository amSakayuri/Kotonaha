import "server-only";
import { cookies } from "next/headers";
import { isLocale, toContentLang, type ContentLang } from "./i18n";
import { LOCALE_COOKIE } from "./preference-keys";

/** Content language for a request: explicit ?lang= wins, then the locale cookie, then Chinese. */
export async function resolveContentLang(
  langParam?: string | string[],
): Promise<ContentLang> {
  const explicit = Array.isArray(langParam) ? langParam[0] : langParam;
  if (explicit === "zh" || explicit === "en") return explicit;
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(cookie) ? toContentLang(cookie) : "zh";
}
