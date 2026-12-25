"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/preferences";
import { commentsEnabled } from "./comments";
import styles from "./reading-guide.module.css";

const icons = {
  react:
    "M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3l5-7c2-1 3 1 3 3l-1 4h5a2 2 0 0 1 2 2.5l-1.5 6.5a2.5 2.5 0 0 1-2.5 2H7",
  share: "M13 4l8 7-8 7v-4c-5 0-8 1.5-10 5 0-7 3-11 10-11V4Z",
  subscribe: "M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7Zm5 10q2 3 4 0",
  comments:
    "M7 17 3 20v-5a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1M10 10h9a3 3 0 0 1 3 3v8l-4-2h-8a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3Z",
  check: "m4 12 5 5L20 6",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

export function ReadingActions({ href }: { href: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url = new URL(href, location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(t("post.copyManually"), url);
    }
  }

  return (
    <div className={styles.actions}>
      {commentsEnabled && (
        <a
          href="#comments"
          aria-label={t("post.react")}
          title={t("post.react")}
        >
          <Icon name="react" />
        </a>
      )}
      <button
        type="button"
        onClick={share}
        aria-label={t("post.copy")}
        title={t("post.copy")}
      >
        <Icon name={copied ? "check" : "share"} />
        {copied && <span role="status">{t("post.copied")}</span>}
      </button>
      <Link
        href="/subscribe"
        aria-label={t("action.subscribe")}
        title={t("action.subscribe")}
      >
        <Icon name="subscribe" />
      </Link>
      <a
        href="#comments"
        aria-label={t("post.comments")}
        title={t("post.comments")}
      >
        <Icon name="comments" />
      </a>
    </div>
  );
}
