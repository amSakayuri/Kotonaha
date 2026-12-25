import { Portrait, Seal } from "@/components/site/identity";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Markdown } from "@/components/markdown";
import { T } from "@/components/site/t";
import { getAbout, getHomeInfo } from "@/lib/api/public";

export const metadata: Metadata = { title: "关于" };

export default async function AboutPage() {
  const home = await getHomeInfo();
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <div className="rise-in grid gap-y-10 lg:grid-cols-12 lg:gap-x-8">
        <header className="lg:col-span-3">
          <div className="lg:sticky lg:top-28">
            <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
              <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
                06
              </span>
              <T k="about.title" />
            </h1>
            <div className="mt-6 flex items-center gap-4 empty:hidden lg:flex-col lg:items-start">
              <Portrait className="size-24 rounded-full object-cover lg:size-32" />
              {home?.ownerName && (
                <span className="font-prose text-[24px]">{home.ownerName}</span>
              )}
            </div>
          </div>
        </header>
        <div className="min-w-0 lg:col-span-8">
          <Suspense fallback={<Skeleton />}>
            <AboutBody />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function AboutBody() {
  const about = await getAbout();
  if (!about) {
    return (
      <p className="text-[15px] text-ink-tertiary">
        <T k="home.unavailable" />
      </p>
    );
  }
  if (!about.markdown.trim()) {
    return (
      <p className="text-[15px] text-ink-tertiary">
        <T k="about.empty" />
      </p>
    );
  }
  return (
    <>
      <Markdown source={about.markdown} className="prose max-w-[38em]" />
      <Seal className="seal mt-12" />
    </>
  );
}

function Skeleton() {
  return (
    <div aria-hidden className="max-w-[38em] space-y-5">
      {[88, 95, 72, 90, 60].map((w, i) => (
        <div
          key={i}
          className="breath h-px bg-rule"
          style={{ width: `${w}%` }}
        />
      ))}
    </div>
  );
}
