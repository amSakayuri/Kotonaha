import "./site.css";
import Link from "next/link";
import { ReaderStats } from "@/components/site/reader-stats";
import { T } from "@/components/site/t";
import { Suspense } from "react";
import { Heartbeat } from "@/components/article/heartbeat";
import { SiteHeader } from "@/components/site/header";
import { getHomeInfo } from "@/lib/api/public";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const { blogName } = await getHomeInfo();
  return (
    <>
      <Suspense fallback={null}>
        <Heartbeat />
      </Suspense>
      <SiteHeader blogName={blogName} />
      <div className="site relative z-10 flex flex-1 flex-col">
        {children}
        <footer className="site-wrap mt-auto text-ink-secondary">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-rule pt-6 pb-4">
            <ReaderStats />
            <Link href="/subscribe" className="ink-link text-[14px]">
              <T k="home.toSubscribe" /> →
            </Link>
          </div>
          <p className="pb-8 font-mono text-[13px]">© {blogName}</p>
        </footer>
      </div>
    </>
  );
}
