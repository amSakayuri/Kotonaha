"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Reader heartbeat — docs/api/reader-statistics.md.
 * Mounted once in the site layout. On /posts/<uuid> or /works/<uuid> or /works/<uuid> it carries that articleId.
 * Reports immediately when visible, then every 30s; pauses while hidden.
 */

const VISITOR_KEY = "kotonaha.visitor";
const INTERVAL = 30_000;
const ARTICLE_PATH =
  /^\/(?:posts|works)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function Heartbeat() {
  const pathname = usePathname();
  const articleId = ARTICLE_PATH.exec(pathname)?.[1];

  useEffect(() => {
    const id = visitorId();
    if (!id) return;
    const body = JSON.stringify(
      articleId ? { visitorId: id, articleId } : { visitorId: id },
    );
    let timer: ReturnType<typeof setInterval> | undefined;

    const send = () => {
      fetch("/api/v1/analytics/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    };
    let first: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (timer || document.visibilityState !== "visible") return;
      // Defer the first beat one tick: a mount that is immediately torn down
      // (Strict Mode, fast route changes) must not fire a duplicate request.
      first = setTimeout(send, 0);
      timer = setInterval(send, INTERVAL);
    };
    const stop = () => {
      clearTimeout(first);
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () =>
      document.visibilityState === "visible" ? start() : stop();

    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", stop);
    };
  }, [articleId]);

  return null;
}
