import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "登录",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const { blogName } = await getHomeInfo();
  return (
    <div className="relative z-10 flex min-h-dvh flex-col px-6 sm:px-12">
      <header className="flex flex-wrap items-baseline justify-between gap-3 pt-8 sm:pt-12">
        <span className="text-[14px] font-semibold tracking-[0.24em] text-ink wrap-anywhere">
          {blogName}
        </span>
        <span className="font-mono text-[12px] tracking-[0.08em] text-ink-tertiary">
          EDITORIAL DESK
        </span>
      </header>

      <main className="flex flex-1 items-center justify-center py-24">
        <section
          className="rise-in w-full max-w-[22rem]"
          aria-labelledby="login-title"
        >
          <p className="font-mono text-[12px] tracking-[0.1em] text-ink-tertiary">
            <span className="text-accent">00</span>
            <span className="mx-2 text-rule">/</span>
            管理
          </p>
          <h1
            id="login-title"
            className="mt-4 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink"
          >
            登录
          </h1>
          <p className="mt-3 text-[14px] leading-[1.7] text-ink-secondary">
            编辑部入口。请使用管理员账户继续。
          </p>

          <div className="mt-12">
            <LoginForm />
          </div>
        </section>
      </main>

      <footer className="flex items-baseline justify-between border-t border-rule py-6 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
        <span className="wrap-anywhere">© 2026 {blogName}</span>
        <span>余白に。</span>
      </footer>
    </div>
  );
}
