import type { MessageKey } from "@/lib/i18n";

export const NAV_ITEMS: { href: string; label: MessageKey }[] = [
  { href: "/posts", label: "nav.posts" },
  { href: "/works", label: "nav.works" },
  { href: "/archive", label: "nav.archive" },
  { href: "/tags", label: "nav.tags" },
  { href: "/projects", label: "nav.projects" },
  { href: "/about", label: "nav.about" },
  { href: "/friends", label: "nav.friends" },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
