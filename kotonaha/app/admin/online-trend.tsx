import { useEffect, useState } from "react";
import { groupDigits } from "@/lib/format";
import {
  clock,
  periods,
  readTrend,
  type Period,
  type Sample,
  type Trend,
} from "./traffic";

function axisStep(peak: number) {
  const raw = Math.max(1, peak / 4);
  const unit = 10 ** Math.floor(Math.log10(raw));
  return Math.ceil(raw / unit) * unit;
}

export function OnlineTrend({ refreshId }: { refreshId: number }) {
  const [period, setPeriod] = useState<Period>(periods[0]);

  return (
    <section aria-labelledby="trend-title">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <h2 id="trend-title" className="text-xl font-semibold">
          在线访客趋势
        </h2>
        <div
          role="group"
          aria-label="最近时间范围"
          className="flex gap-5 text-sm sm:gap-6"
        >
          {periods.map((item) => (
            <button
              key={item.minutes}
              aria-pressed={item.range === period.range}
              onClick={() => setPeriod(item)}
              className="min-h-10 min-w-10 cursor-pointer border-b border-transparent text-ink-secondary hover:text-ink aria-pressed:border-accent aria-pressed:font-medium aria-pressed:text-accent"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <TrendPanel key={period.range} period={period} refreshId={refreshId} />
    </section>
  );
}

function TrendPanel({
  period,
  refreshId,
}: {
  period: Period;
  refreshId: number;
}) {
  const [trend, setTrend] = useState<Trend>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(12_000),
    ]);
    readTrend(period.range, signal)
      .then((data) => {
        if (signal.aborted) return;
        if (!data) {
          window.location.replace("/admin/login");
          return;
        }
        setTrend(data);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [period.range, refreshId]);

  if (!trend?.samples.length) {
    return (
      <p
        role={failed ? "alert" : "status"}
        className="grid min-h-64 place-items-center text-sm text-ink-secondary"
      >
        {failed
          ? "无法加载在线趋势，请刷新重试。"
          : trend
            ? "这段时间暂无采样记录。"
            : "正在获取在线趋势…"}
      </p>
    );
  }

  return (
    <>
      {failed && (
        <p role="alert" className="mt-4 text-sm text-accent">
          在线趋势更新失败，图中保留了上次获取的数据。
        </p>
      )}
      <TrendChart period={period} trend={trend} />
    </>
  );
}

function TrendChart({ period, trend }: { period: Period; trend: Trend }) {
  const { samples: points, intervalSeconds } = trend;
  const [selected, setSelected] = useState<number>();
  const end = points[points.length - 1].time;
  const duration = period.minutes * 60_000;
  const start = end - duration;
  const counts = points.map((point) => point.online);
  const peak = Math.max(...counts);
  const step = axisStep(peak);
  const ceiling = 4 * step;
  const last = points.length - 1;
  const index = points.findIndex((point) => point.time === selected);
  const active = index < 0 ? last : index;
  const current = points[active];
  const divisions = period.minutes === 15 ? 3 : 6;
  const timeLabel =
    period.minutes === 1440
      ? new Date(current.time).toLocaleDateString("zh-CN", {
          timeZone: "Asia/Shanghai",
          month: "numeric",
          day: "numeric",
        }) +
        " " +
        clock(current.time, true)
      : clock(current.time, true);
  const x = (point: Sample) => (point.time - start) / duration;
  const y = (point: Sample) => 1 - point.online / ceiling;

  // 断开的采样段分别绘制，未采样的时间不能当成零人或连续在线。
  const gap = (a: Sample, b: Sample) =>
    b.time - a.time > intervalSeconds * 1000;
  const line = points
    .map((point, index) => {
      const command = !index || gap(points[index - 1], point) ? "M" : "L";
      return `${command}${x(point) * 1000},${y(point) * 300}`;
    })
    .join(" ");

  function inspect(clientX: number, bounds: DOMRect) {
    const time = start + ((clientX - bounds.left) / bounds.width) * duration;
    const index = points.reduce(
      (best, point, i) =>
        Math.abs(point.time - time) < Math.abs(points[best].time - time)
          ? i
          : best,
      0,
    );
    setSelected(points[index].time);
  }

  return (
    <>
      <div className="mt-4 flex flex-wrap justify-between gap-2 font-ui-sm text-[13px] text-ink-secondary">
        <p className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-5 bg-accent" />
          在线人数
          <span className="font-mono text-ink">
            {groupDigits(current.online)}
          </span>
          <span className="font-mono">{timeLabel}</span>
        </p>
        <p>
          采样峰值{" "}
          <span className="font-mono text-ink">{groupDigits(peak)}</span> 人
        </p>
      </div>
      <div
        className="mt-9 mr-5 mb-12 flex h-[clamp(12rem,30vh,21rem)] font-mono text-xs text-ink-tertiary"
        style={{ marginLeft: `max(2rem, ${String(ceiling).length + 2}ch)` }}
      >
        <div
          role="slider"
          tabIndex={0}
          aria-label="查看在线访客采样，使用左右方向键切换"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active}
          aria-valuetext={`${timeLabel}，${current.online} 人`}
          onKeyDown={(event) => {
            switch (event.key) {
              case "ArrowLeft":
              case "ArrowDown":
                setSelected(points[Math.max(0, active - 1)].time);
                break;
              case "ArrowRight":
              case "ArrowUp":
                setSelected(points[Math.min(last, active + 1)].time);
                break;
              case "Home":
                setSelected(points[0].time);
                break;
              case "End":
              case "Escape":
                setSelected(undefined);
                break;
              default:
                return;
            }
            event.preventDefault();
          }}
          onBlur={() => setSelected(undefined)}
          onPointerDown={(event) =>
            inspect(event.clientX, event.currentTarget.getBoundingClientRect())
          }
          onPointerMove={(event) =>
            inspect(event.clientX, event.currentTarget.getBoundingClientRect())
          }
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setSelected(undefined);
          }}
          className="relative w-full cursor-crosshair touch-pan-y select-none"
        >
          {[0, 1, 2, 3, 4].map((tick) => (
            <div
              key={tick}
              className="absolute w-full border-t border-rule"
              style={{ bottom: `${tick * 25}%` }}
            >
              <span className="absolute right-full mr-3 -translate-y-1/2">
                {tick * step}
              </span>
            </div>
          ))}
          {Array.from({ length: divisions + 1 }, (_, tick) => (
            <span
              key={tick}
              className={`absolute top-full mt-3 -translate-x-1/2 ${divisions === 6 && tick % 2 ? "hidden sm:block" : ""}`}
              style={{ left: `${(tick / divisions) * 100}%` }}
            >
              {clock(start + (tick / divisions) * duration)}
            </span>
          ))}
          <svg
            aria-hidden
            className="absolute size-full overflow-visible"
            viewBox="0 0 1000 300"
            preserveAspectRatio="none"
          >
            <path
              d={line}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </svg>
          {points.map(
            (point, i) =>
              (!i || gap(points[i - 1], point)) &&
              (i === last || gap(point, points[i + 1])) && (
                <span
                  key={point.time}
                  className="absolute size-1.5 -translate-1/2 rounded-full bg-accent"
                  style={{
                    left: `${x(point) * 100}%`,
                    top: `${y(point) * 100}%`,
                  }}
                />
              ),
          )}
          <div
            className={`absolute h-full ${index >= 0 ? "border-l border-dashed border-ink-tertiary" : ""}`}
            style={{ left: `${x(current) * 100}%` }}
          >
            <span
              className="absolute size-2.5 -translate-1/2 rounded-full bg-accent ring-4 ring-accent-soft"
              style={{ top: `${y(current) * 100}%` }}
            />
          </div>
          {last === 0 && (
            <p className="absolute inset-0 m-auto h-fit w-fit bg-paper px-3 text-center font-ui-sm text-[13px] text-ink-secondary">
              当前时段仅有一个采样点
            </p>
          )}
        </div>
      </div>
      <footer className="flex flex-wrap justify-between gap-2 border-t border-rule pt-4 font-ui-sm text-xs leading-5 text-ink-secondary">
        <p>服务器每 {intervalSeconds} 秒采样一次，空白时段无记录。</p>
        <p>共 {groupDigits(points.length)} 个采样点 · 北京时间</p>
      </footer>
    </>
  );
}
