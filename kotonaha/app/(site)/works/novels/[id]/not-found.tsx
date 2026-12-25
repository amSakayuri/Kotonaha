import Link from "next/link";
import { T } from "@/components/site/t";

export default function NovelNotFound() {
  return (
    <div className="rise-in mx-auto w-full max-w-[1200px] px-5 py-32 sm:px-8 lg:grid lg:grid-cols-12 lg:gap-x-8">
      <div className="lg:col-span-8 lg:col-start-4">
        <p className="font-mono text-[48px] leading-none text-ink-tertiary">
          404
        </p>
        <p className="mt-6 font-prose text-[20px] text-ink">
          <T k="works.novelNotFound" />
        </p>
        <p className="mt-10 text-[14px]">
          <Link
            href="/works"
            className="text-ink-secondary transition-colors duration-[120ms] hover:text-accent"
          >
            ← <T k="works.backToWorks" />
          </Link>
        </p>
      </div>
    </div>
  );
}
