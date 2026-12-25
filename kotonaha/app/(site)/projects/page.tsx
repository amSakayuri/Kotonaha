/* eslint-disable @next/next/no-img-element -- project images are arbitrary same-origin or HTTPS URLs set by the author */
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton, Pagination } from "@/components/article/list";
import { T } from "@/components/site/t";
import { getProjects, type Project } from "@/lib/api/public";
import { resolveContentLang } from "@/lib/content-lang";

export const metadata: Metadata = { title: "项目" };

const PAGE_SIZE = 12;

export default function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 pt-16 pb-32 sm:px-8 lg:pt-24">
      <Suspense fallback={<ListSkeleton />}>
        <ProjectList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ProjectList({
  searchParams,
}: {
  searchParams: PageProps<"/projects">["searchParams"];
}) {
  const sp = await searchParams;
  const rawPage = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page =
    Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 10000 ? rawPage : 1;
  const lang = await resolveContentLang(sp.lang);
  const data = await getProjects(page, PAGE_SIZE, lang);
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const offset = data ? (data.page - 1) * data.limit : 0;

  return (
    <div className="rise-in">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-8 lg:mb-3">
        <h1 className="flex items-baseline gap-3 text-[36px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
          <span className="font-mono text-[14px] font-normal tracking-[0.08em] text-accent">
            05
          </span>
          <T k="projects.title" />
        </h1>
        {data && data.total > 0 && (
          <p className="font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            {data.total} <T k="projects.count" />
          </p>
        )}
      </header>

      {!data ? (
        <p className="mt-10 text-[15px] text-ink-tertiary">
          <T k="home.unavailable" />
        </p>
      ) : data.items.length === 0 ? (
        <p className="mt-10 text-[15px] text-ink-tertiary">
          <T k="projects.empty" />
        </p>
      ) : (
        <>
          <ol>
            {data.items.map((project, i) => (
              <ProjectCard
                key={project.id}
                project={project}
                index={offset + i + 1}
              />
            ))}
          </ol>
          {pageCount > 1 && (
            <Pagination
              page={data.page}
              pageCount={pageCount}
              basePath="/projects"
            />
          )}
        </>
      )}
    </div>
  );
}

function isExternal(url: string) {
  return /^https?:\/\//i.test(url);
}

/*
 * One project per row: editorial caption (number · logo · name, description,
 * link) on the left, thumbnail plate on the right; stacked on narrow screens. The whole card is clickable when
 * the project has a URL.
 */
function ProjectCard({ project, index }: { project: Project; index: number }) {
  const url = project.projectUrl;
  const external = url ? isExternal(url) : false;
  const name = project.name?.trim() || null;

  const linkProps = external
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};
  const title = url ? (
    <Link
      href={url}
      {...linkProps}
      className="transition-colors duration-[120ms] group-hover:text-accent after:absolute after:inset-0 after:content-['']"
    >
      {name ?? <T k="projects.visit" />}
    </Link>
  ) : (
    name
  );

  return (
    <li className="group relative grid gap-y-6 border-b border-rule py-12 md:grid-cols-12 md:gap-x-10 md:py-14">
      {/* Text column */}
      <div className="flex min-w-0 flex-col md:col-span-5 md:order-1 md:justify-center">
        <span className="font-mono text-[12px] tracking-[0.04em] text-ink-tertiary transition-colors duration-[240ms] group-hover:text-accent">
          {String(index).padStart(2, "0")}
        </span>
        <div className="mt-4 flex items-center gap-3">
          <img
            src={project.logoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-10 shrink-0 rounded-[4px] border border-rule bg-paper-raised object-contain p-1"
          />
          {(name || url) && (
            <h2 className="min-w-0 text-[22px] leading-[1.4] font-semibold text-ink">
              {title}
            </h2>
          )}
        </div>
        <p className="mt-5 text-[15px] leading-[1.85] whitespace-pre-line text-ink-secondary">
          {project.description}
        </p>
        {url && name && (
          <p className="mt-6 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary transition-colors duration-[120ms] group-hover:text-accent md:mt-8">
            {external ? hostOf(url) : url}
            <span
              aria-hidden
              className="ml-1.5 inline-block transition-transform duration-[240ms] ease-[var(--ease-out)] group-hover:translate-x-0.5"
            >
              {external ? "↗" : "→"}
            </span>
          </p>
        )}
      </div>

      {/* Plate */}
      <div className="-order-1 overflow-hidden rounded-[2px] border border-rule bg-paper-sunken md:order-2 md:col-span-7">
        <img
          src={project.coverImageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="aspect-[16/10] w-full object-cover transition-[transform,opacity] duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.02] group-hover:opacity-95"
        />
      </div>
    </li>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
