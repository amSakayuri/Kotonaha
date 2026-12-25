"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { LOCALES, LOCALE_NAMES, toContentLang, type Locale } from "@/lib/i18n";
import { useLocale, useT, useTheme } from "@/lib/preferences";
import {
  CloseIcon,
  FeedIcon,
  LanguageIcon,
  MenuIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from "./icons";
import { NAV_ITEMS, isActive } from "./nav-items";

const iconButton =
  "inline-flex size-9 items-center sm:size-10 justify-center rounded-[4px] text-ink-secondary transition-colors duration-[120ms] hover:text-ink hover:bg-paper-sunken";

export function SiteHeader({ blogName }: { blogName: string }) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rule bg-paper/90 backdrop-blur-[6px] supports-[not(backdrop-filter:blur(1px))]:bg-paper">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center px-3 min-[360px]:px-5 sm:gap-4 sm:px-8 lg:gap-8">
          <Link
            href="/"
            title={blogName}
            className="max-w-[40vw] truncate text-[15px] font-semibold tracking-[0.14em] text-ink transition-colors duration-[120ms] hover:text-accent min-[360px]:tracking-[0.24em] sm:shrink-0 xl:max-w-[16rem]"
          >
            {blogName}
          </Link>

          <div className="hidden min-w-0 flex-1 justify-center sm:flex">
            <Suspense fallback={<SearchBox shortcut={false} />}>
              <ActiveNavItems Component={HeaderSearch} />
            </Suspense>
          </div>
          <div className="flex-1 sm:hidden" />

          <nav aria-label={t("nav.primary")} className="hidden xl:block">
            {/* Pathname-dependent parts sit in Suspense so dynamic routes keep a static shell. */}
            <Suspense fallback={<DesktopNavItems pathname="" />}>
              <ActiveNavItems Component={DesktopNavItems} />
            </Suspense>
          </nav>

          <div className="flex shrink-0 items-center gap-0.5 xl:border-l xl:border-rule xl:pl-4">
            <Link
              href="/search"
              className={`${iconButton} sm:hidden`}
              onClick={closeMenu}
              aria-label={t("search.label")}
              title={t("search.label")}
            >
              <SearchIcon />
            </Link>
            <Suspense fallback={<SubscribeLink pathname="" />}>
              <ActiveNavItems Component={SubscribeLink} />
            </Suspense>
            <LanguageMenu />
            <ThemeToggle />
            <button
              type="button"
              className={`${iconButton} xl:hidden`}
              aria-label={menuOpen ? t("nav.close") : t("nav.menu")}
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>
      </header>
      {/* Outside <header>: its backdrop-filter would become the containing block of this fixed panel. */}
      {menuOpen && <MobileMenu onClose={closeMenu} />}
      <Suspense fallback={null}>
        <OnRouteChange callback={closeMenu} />
      </Suspense>
    </>
  );
}

function HeaderSearch({ pathname }: NavItemsProps) {
  return <SearchBox onSearchPage={pathname === "/search"} />;
}
function SearchBox({
  shortcut = true,
  onSearchPage = false,
}: {
  shortcut?: boolean;
  onSearchPage?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  // "/" or Ctrl/⌘+K focuses search (docs/ui/navigation-and-layout.md).
  useEffect(() => {
    if (!shortcut) return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target?.closest(
        "input, textarea, select, [contenteditable='true']",
      );
      if (
        (e.key === "/" && !typing) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        if (onSearchPage) document.getElementById("search-term")?.focus();
        else if (inputRef.current?.getClientRects().length)
          inputRef.current.focus();
        else router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, onSearchPage, router]);

  if (onSearchPage) return null;
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = inputRef.current?.value.trim() ?? "";
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  }

  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className="group relative w-full max-w-[18rem]"
    >
      <label htmlFor={id} className="sr-only">
        {t("search.label")}
      </label>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-ink-tertiary transition-colors duration-[120ms] group-focus-within:text-ink" />
      <input
        ref={inputRef}
        id={id}
        name="q"
        maxLength={200}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={t("search.placeholder")}
        className="peer block h-9 w-full border-b border-transparent bg-transparent pr-8 pl-7 text-[15px] text-ink transition-colors duration-[240ms] outline-none placeholder:text-[14px] placeholder:text-ink-tertiary hover:border-ink-tertiary focus:border-ink [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-0 hidden -translate-y-1/2 rounded-[2px] border border-rule px-1.5 font-mono text-[11px] leading-[18px] text-ink-tertiary peer-focus:opacity-0 sm:block">
        /
      </kbd>
    </form>
  );
}

function ThemeToggle() {
  const t = useT();
  const [theme, setTheme] = useTheme();
  const dark = theme === "sumi";
  const label = dark ? t("action.themeToLight") : t("action.themeToDark");
  return (
    <button
      type="button"
      className={iconButton}
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? "kami" : "sumi")}
    >
      {/* Before hydration the effective theme is unknown; render both and let CSS pick. */}
      {theme === null ? (
        <>
          <MoonIcon className="dark-hidden" />
          <SunIcon className="light-hidden" />
        </>
      ) : dark ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )}
    </button>
  );
}

function LanguageMenu() {
  const t = useT();
  const router = useRouter();
  const [locale, setLocale] = useLocale();
  const [open, setOpen] = useState(false);

  function switchTo(code: Locale) {
    setOpen(false);
    if (code === locale) return;
    setLocale(code);
    // Server-rendered content (article lists / bodies) follows the locale cookie.
    // An explicit ?lang= in the URL takes precedence, so rewrite it as well.
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", toContentLang(code));
      router.replace(`${url.pathname}${url.search}${url.hash}`, {
        scroll: false,
      });
    } else {
      router.refresh();
    }
  }
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={iconButton}
        aria-label={t("action.language")}
        title={t("action.language")}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <LanguageIcon />
      </button>
      {open && (
        <ul
          id={menuId}
          className="pop-in absolute top-full right-0 mt-2 w-40 rounded-[2px] border border-rule bg-paper-raised py-1.5 shadow-[0_1px_2px_rgb(43_41_37/0.04),0_8px_24px_rgb(43_41_37/0.06)]"
        >
          {LOCALES.map((code) => (
            <li key={code}>
              <button
                type="button"
                lang={code}
                aria-current={code === locale ? "true" : undefined}
                onClick={() => switchTo(code)}
                className="flex w-full items-baseline justify-between px-4 py-2 text-left text-[14px] text-ink-secondary transition-colors duration-[120ms] hover:bg-paper-sunken hover:text-ink aria-[current=true]:text-accent"
              >
                {LOCALE_NAMES[code]}
                <span className="font-mono text-[11px] text-ink-tertiary">
                  {code === "zh-CN" ? "ZH" : code.toUpperCase()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  const t = useT();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <nav
      id="site-menu"
      aria-label={t("nav.primary")}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) onClose();
      }}
      className="fade-in fixed inset-x-0 top-16 bottom-0 z-30 overflow-y-auto bg-paper px-5 pt-10 pb-16 sm:px-8 xl:hidden"
    >
      <div className="mx-auto mb-8 max-w-[1200px] sm:hidden">
        <SearchBox shortcut={false} />
      </div>
      <Suspense fallback={<MobileNavItems pathname="" />}>
        <ActiveNavItems Component={MobileNavItems} />
      </Suspense>
    </nav>
  );
}

/* ── Pathname-aware pieces (rendered inside Suspense) ───────────────── */

type NavItemsProps = { pathname: string };

function ActiveNavItems({
  Component,
}: {
  Component: (props: NavItemsProps) => ReactNode;
}) {
  return <Component pathname={usePathname()} />;
}

/** Calls `callback` whenever the pathname changes (not on mount). */
function OnRouteChange({ callback }: { callback: () => void }) {
  const pathname = usePathname();
  const first = useRef(pathname);
  useEffect(() => {
    if (first.current === pathname) return;
    first.current = pathname;
    callback();
  }, [pathname, callback]);
  return null;
}

function SubscribeLink({ pathname }: NavItemsProps) {
  const t = useT();
  return (
    <Link
      href="/subscribe"
      aria-current={pathname === "/subscribe" ? "page" : undefined}
      className={`${iconButton} aria-[current=page]:text-accent`}
      aria-label={t("action.subscribe")}
      title={t("action.subscribe")}
    >
      <FeedIcon />
    </Link>
  );
}

function DesktopNavItems({ pathname }: NavItemsProps) {
  const t = useT();
  return (
    <ol className="flex items-center gap-8">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`group relative flex items-baseline gap-1.5 py-2 text-[15px] transition-colors duration-[120ms] ${
                active ? "text-accent" : "text-ink-secondary hover:text-ink"
              }`}
            >
              {t(item.label)}
              <span
                aria-hidden
                className={`absolute inset-x-0 bottom-0 h-px origin-left bg-current transition-transform duration-[240ms] ease-[var(--ease-out)] ${
                  active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                }`}
              />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function MobileNavItems({ pathname }: NavItemsProps) {
  const t = useT();
  return (
    <ol className="menu-index mx-auto max-w-[1200px]">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href} className="border-b border-rule">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-baseline gap-5 py-5 text-[24px] font-medium transition-colors duration-[120ms] ${
                active ? "text-accent" : "text-ink hover:text-accent"
              }`}
            >
              {t(item.label)}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
