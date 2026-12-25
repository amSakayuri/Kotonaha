"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_LOCALE,
  MESSAGES,
  isLocale,
  type Locale,
  type MessageKey,
} from "./i18n";

/*
 * Theme and language preferences live in localStorage and are mirrored onto <html>
 * (data-theme / lang) by an inline script before first paint — see PREFERENCE_SCRIPT.
 * Components subscribe to <html> attribute changes so every island stays in sync.
 */

import {
  LOCALE_COOKIE,
  LOCALE_KEY,
  THEME_KEY,
  type Theme,
} from "./preference-keys";

function subscribeHtml(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang", "data-theme"],
  });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", callback);
  };
}

function readLocale(): Locale {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

function readTheme(): Theme {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "kami" || explicit === "sumi") return explicit;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "sumi"
    : "kami";
}

export function useLocale() {
  const locale = useSyncExternalStore(
    subscribeHtml,
    readLocale,
    () => DEFAULT_LOCALE,
  );
  const setLocale = useCallback((next: Locale) => {
    document.documentElement.lang = next;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {}
  }, []);
  return [locale, setLocale] as const;
}

export function useT() {
  const [locale] = useLocale();
  return useCallback((key: MessageKey) => MESSAGES[locale][key], [locale]);
}

/** Server snapshot is null: the effective theme is only known on the client. */
export function useTheme() {
  const theme = useSyncExternalStore<Theme | null>(
    subscribeHtml,
    readTheme,
    () => null,
  );
  const setTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  }, []);
  return [theme, setTheme] as const;
}
