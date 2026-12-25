"use client";

import type { MessageKey } from "@/lib/i18n";
import { useT } from "@/lib/preferences";

/** Localized UI string for use inside server components. */
export function T({ k }: { k: MessageKey }) {
  return useT()(k);
}
