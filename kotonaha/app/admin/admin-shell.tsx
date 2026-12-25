"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

export function AdminShell({
  blogName,
  username,
  section = "overview",
  focusMode = false,
  canLeave,
  children,
}: {
  blogName: string;
  username: string;
  focusMode?: boolean;
  section?:
    | "overview"
    | "posts"
    | "projects"
    | "friends"
    | "assets"
    | "subscriptions"
    | "deliveries"
    | "settings"
    | "account";
  canLeave?: () => boolean;
  children: ReactNode;
}) {
  const [logout, setLogout] = useState<"idle" | "pending" | "failed">("idle");

  async function signOut() {
    if (canLeave && !canLeave()) return;
    setLogout("pending");
    try {
      const response = await fetch("/api/v1/admin/auth/logout", {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      window.location.replace("/admin/login");
    } catch {
      setLogout("failed");
    }
  }

  return (
    <div
      lang="zh-CN"
      className="relative z-10 flex min-h-dvh flex-col lg:flex-row"
    >
      {!focusMode && (
        <aside className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-sunken/50 px-5 py-3 sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-8 lg:pt-12 lg:pb-20">
          <div>
            <p className="text-[14px] font-semibold tracking-[0.24em] wrap-anywhere">
              {blogName}
            </p>
            <p className="mt-1 hidden font-mono text-xs tracking-[0.08em] text-ink-tertiary lg:block">
              EDITORIAL DESK
            </p>
          </div>
          <nav
            aria-label="后台导航"
            className="order-last flex w-full flex-wrap items-center gap-x-3 border-t border-rule sm:gap-x-6 lg:order-none lg:mt-14 lg:block"
          >
            {(
              [
                ["overview", "/admin", "01", "概览"],
                ["posts", "/admin/posts", "02", "文章"],
                ["projects", "/admin/projects", "03", "项目"],
                ["assets", "/admin/assets", "04", "资源"],
                ["subscriptions", "/admin/subscriptions", "05", "订阅"],
                ["deliveries", "/admin/deliveries", "06", "邮件投递"],
                ["settings", "/admin/settings", "07", "设置"],
                ["account", "/admin/account", "08", "账户"],
                ["friends", "/admin/friends", "09", "友链"],
              ] as const
            ).map(([name, href, number, label]) => (
              <Link
                key={name}
                href={href}
                aria-current={section === name ? "page" : undefined}
                onNavigate={(event) => {
                  if (canLeave && !canLeave()) event.preventDefault();
                }}
                className="flex min-h-11 items-center gap-1.5 border-rule text-sm text-ink-secondary hover:text-ink aria-[current=page]:font-medium aria-[current=page]:text-accent sm:gap-2 sm:text-[15px] lg:gap-4 lg:border-b lg:py-3"
              >
                <span className="hidden font-mono text-xs sm:inline">
                  {number}
                </span>
                {label}
              </Link>
            ))}
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto flex min-h-10 items-center gap-2 text-sm text-ink-secondary hover:text-ink hover:underline lg:mt-4"
            >
              访问博客 <span aria-hidden>↗</span>
            </Link>
          </nav>
          <div className="lg:mt-auto lg:border-t lg:border-rule lg:pt-4">
            <div className="flex items-center justify-between gap-3">
              <span
                className="hidden truncate font-mono text-[13px] lg:block"
                title={username}
              >
                {username}
              </span>
              <button
                onClick={signOut}
                disabled={logout === "pending"}
                className="min-h-10 shrink-0 cursor-pointer text-sm text-ink-secondary hover:text-accent disabled:opacity-50"
              >
                {logout === "pending" ? "正在退出" : "退出登录"}
              </button>
            </div>
            {logout === "failed" && (
              <p role="alert" className="text-sm text-accent">
                退出失败，请重试。
              </p>
            )}
          </div>
        </aside>
      )}
      <main
        className={
          focusMode
            ? "mx-auto w-full max-w-[1600px] min-w-0 px-4 py-3 sm:px-10"
            : "rise-in mx-auto w-full max-w-[1200px] min-w-0 px-5 py-8 sm:px-10 sm:py-12 lg:px-14 xl:px-20"
        }
      >
        {children}
      </main>
    </div>
  );
}
