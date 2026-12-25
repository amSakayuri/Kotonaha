"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/lib/preferences";
import { ReadingActions } from "./reading-actions";
import styles from "./reading-guide.module.css";

type Section = { id: string; label: string; sub: boolean; position: number };

// 参考视频中的单侧弧线。速度只影响波峰的宽度和高度，不产生周期性振荡。
function drawCurve(
  track: HTMLDivElement,
  path: SVGPathElement,
  center: number,
  height: number,
  speed: number,
  strength: number,
) {
  const edge = Math.min(1, center / 60, (height - center) / 60);
  const amplitude = (10 + 13 * speed) * edge * strength;
  const width = 21 + 9 * speed;
  function offset(y: number) {
    if (Math.abs(y) >= 100) return 0;
    const taper = Math.max(
      0,
      Math.min(1, (center + y) / 24, (height - center - y) / 24),
    );
    return amplitude * Math.exp(-0.5 * (y / width) ** 2) * taper;
  }

  let d = "M1 -100";
  for (let y = -96; y < 100; y += 4) {
    d += "L" + (1 + offset(y)).toFixed(2) + " " + y;
  }
  path.setAttribute("d", d + "L1 100");
  // 章节节点沿同一条曲线移动，避免波峰经过时圆点悬空。
  for (const dot of track.getElementsByTagName("i")) {
    const y = (parseFloat(dot.style.top) / 100) * height;
    const x = offset(y - center);
    if (x || dot.style.translate) dot.style.translate = x ? x + "px" : "";
  }
  track.style.setProperty("--center", center + "px");
  track.style.setProperty("--label-opacity", String(1 - speed * 0.56));
}

export function ReadingGuide({ href }: { href: string }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const gradient = useId();
  const track = useRef<HTMLDivElement>(null);
  const wave = useRef<SVGPathElement>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [active, setActive] = useState(-1);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const container = root.current;
    const prose = container
      ?.closest("article")
      ?.querySelector<HTMLElement>(".prose");
    if (!container || !prose) return;
    const element = container;
    const body = prose;
    const headings = Array.from(
      body.querySelectorAll<HTMLElement>("h1,h2,h3,h4"),
    );
    const links = headings.map((heading, i) => {
      heading.id = "section-" + (i + 1);
      return {
        id: heading.id,
        label: heading.innerText.trim(),
        sub: heading.matches("h3,h4"),
      };
    });
    let frame = 0;
    let offsets: number[] = [];
    let measure = true;
    const motion = window.matchMedia(
      "(min-width: 1024px) and (any-hover: hover) and (prefers-reduced-motion: no-preference)",
    );
    let waveFrame = 0;
    let lastTime = 0;
    let target = 0;
    let center = 0;
    let height = 0;
    let speed = 0;
    let strength = 0;

    function animateWave(now: number) {
      waveFrame = 0;
      if (!motion.matches || !wave.current || !track.current) return;
      const dt = Math.min(50, Math.max(1, now - lastTime));
      lastTime = now;
      const delta = (target - center) * (1 - Math.exp(-dt / 50));
      center += delta;
      const velocity = Math.min(1, Math.abs(delta) / dt / 0.26);
      speed += (velocity - speed) * (1 - Math.exp(-dt / 115));
      const goal = element.hasAttribute("data-reading") ? 1 : 0;
      strength += (goal - strength) * (1 - Math.exp(-dt / 70));
      const settled =
        Math.abs(target - center) < 0.1 &&
        speed < 0.01 &&
        Math.abs(goal - strength) < 0.01;
      if (settled) {
        center = target;
        speed = 0;
        strength = goal;
      }
      drawCurve(track.current, wave.current, center, height, speed, strength);
      if (!settled) waveFrame = requestAnimationFrame(animateWave);
    }

    function update() {
      const rect = body.getBoundingClientRect();
      const visible = Math.max(1, window.innerHeight - 96);
      const distance = rect.height - visible;
      if (measure) {
        height = track.current?.clientHeight ?? 0;
        measure = false;
        offsets = headings.map((h) => h.getBoundingClientRect().top - rect.top);
        setSections(
          links.map((link, i) => ({
            ...link,
            position: Math.min(1, offsets[i] / Math.max(rect.height, 1)),
          })),
        );
      }
      const progress =
        distance <= 0
          ? Number(rect.bottom <= window.innerHeight)
          : Math.min(1, Math.max(0, (96 - rect.top) / distance));
      target = progress * height;
      // 正文随滚动移入或移出光标下方时，即使鼠标没动也要切换。
      const reading = motion.matches && body.matches(":hover");
      element.toggleAttribute("data-reading", reading);
      if (!reading || !strength) center = target;
      if (motion.matches && (reading || strength) && !waveFrame) {
        lastTime = performance.now() - 16;
        waveFrame = requestAnimationFrame(animateWave);
      }
      element.style.setProperty("--progress", String(progress));
      setPercent(Math.round(progress * 100));
      const cutoff = Math.max(116, window.innerHeight * 0.25) - rect.top;
      let index = offsets.length - 1;
      if (progress < 1 || window.scrollY === 0) {
        while (index >= 0 && offsets[index] > cutoff) index--;
      }
      setActive(index);
    }
    function queue() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    function resize() {
      measure = true;
      queue();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(body);
    headings.find((h) => "#" + h.id === location.hash)?.scrollIntoView();
    queue();
    body.addEventListener("pointerenter", queue);
    body.addEventListener("pointerleave", queue);
    motion.addEventListener("change", resize);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      delete element.dataset.reading;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(waveFrame);
      observer.disconnect();
      body.removeEventListener("pointerenter", queue);
      body.removeEventListener("pointerleave", queue);
      motion.removeEventListener("change", resize);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", resize);
    };
  }, []);

  useEffect(() => {
    const toc = list.current;
    const item = toc?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!toc || !item) return;
    const delta =
      item.getBoundingClientRect().top - toc.getBoundingClientRect().top;
    if (delta < 0 || delta + item.offsetHeight > toc.clientHeight) {
      toc.scrollTop += delta - toc.clientHeight / 2;
    }
  }, [active, sections]);

  const links = sections.map((section, i) => (
    <li key={section.id}>
      <a
        href={"#" + section.id}
        title={section.label}
        className={section.sub ? styles.sub : undefined}
        aria-current={active === i ? "location" : undefined}
        onClick={() => {
          if (menu.current) menu.current.open = false;
        }}
      >
        {section.label}
      </a>
    </li>
  ));
  return (
    <div ref={root} className={styles.guide}>
      <div className={styles.mobile}>
        <div aria-hidden className={styles.bar} />
        {links.length > 0 && (
          <details ref={menu}>
            <summary>{t("post.contents")}</summary>
            <ol className={styles.toc}>{links}</ol>
          </details>
        )}
        <ReadingActions href={href} />
      </div>
      <nav className={styles.rail} aria-label={t("post.contents")}>
        <div className={styles.sticky}>
          <div ref={track} aria-hidden className={styles.track}>
            <div className={styles.line}>
              <svg viewBox="0 -100 32 200" fill="none">
                <defs>
                  <linearGradient
                    id={gradient}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    x2="0"
                    y1="-100"
                    y2="100"
                  >
                    <stop offset="23%" stopColor="var(--rule)" />
                    <stop offset="26%" stopColor="var(--accent)" />
                    <stop offset="74%" stopColor="var(--accent)" />
                    <stop offset="77%" stopColor="var(--rule)" />
                  </linearGradient>
                </defs>
                <path
                  ref={wave}
                  d="M1 -100 V100"
                  stroke={`url(#${gradient})`}
                  strokeWidth="1.25"
                />
              </svg>
            </div>
            {sections.map((s, i) => (
              <i
                key={s.id}
                data-active={active === i}
                style={{ top: s.position * 100 + "%" }}
              />
            ))}
            <div className={styles.marker}>
              <span>{sections[active]?.label || t("post.start")}</span>
              <b>{percent}%</b>
            </div>
          </div>
          <div className={styles.panel}>
            {links.length > 0 && (
              <ol ref={list} className={styles.toc}>
                {links}
              </ol>
            )}
            <svg
              className={styles.wave}
              width="94"
              height="8"
              viewBox="0 0 94 8"
              aria-hidden
            >
              <path
                d="M1 4 Q12 0 24 4 T47 4 T70 4 T93 4"
                stroke="currentColor"
                fill="none"
              />
            </svg>
            <div
              className={styles.progress}
              role="progressbar"
              aria-label={t("post.progress")}
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden
              >
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  stroke="var(--rule)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  pathLength="100"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  transform="rotate(-90 10 10)"
                  strokeDasharray={percent + " 100"}
                />
              </svg>
              {percent}%
            </div>
            <button
              className={styles.top}
              onClick={() =>
                window.scrollTo({
                  top: 0,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                })
              }
            >
              <span aria-hidden>↑</span>
              {t("post.top")}
            </button>
            <ReadingActions href={href} />
          </div>
        </div>
      </nav>
    </div>
  );
}

export function YearLinks({
  years,
}: {
  years: { year: string; count: number }[];
}) {
  const t = useT();
  const [active, setActive] = useState("");
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const groups = years.map((y) =>
      nav.current?.closest("main")?.querySelector("#y" + y.year),
    );
    function update() {
      let index = 0;
      for (let i = 1; i < groups.length; i++) {
        if ((groups[i]?.getBoundingClientRect().top ?? Infinity) > 120) break;
        index = i;
      }
      if (
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 1
      )
        index = years.length - 1;
      setActive(years[index]?.year ?? "");
    }
    const frame = requestAnimationFrame(update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, [years]);
  return (
    <nav
      ref={nav}
      aria-label={t("archive.years")}
      className="mt-5 flex flex-wrap gap-x-5 lg:mt-10 lg:max-h-[60vh] lg:flex-col lg:flex-nowrap lg:overflow-y-auto"
    >
      {years.map(({ year, count }) => (
        <a
          key={year}
          href={"#y" + year}
          aria-current={active === year ? "location" : undefined}
          className="ink-link flex min-h-10 items-center justify-between gap-2 pr-3 font-mono text-[13px] text-ink-secondary aria-[current=location]:text-accent"
        >
          {year}
          <span className="text-[12px]">{count}</span>
        </a>
      ))}
    </nav>
  );
}
