export const POLL_MS = 30_000;

export const periods = [
  { range: "15m", label: "15 分钟", minutes: 15 },
  { range: "1h", label: "1 小时", minutes: 60 },
  { range: "24h", label: "24 小时", minutes: 1440 },
] as const;

export type Period = (typeof periods)[number];
export type Sample = { time: number; online: number };
export type Trend = {
  range: Period["range"];
  intervalSeconds: number;
  samples: Sample[];
};
export type Stats = {
  onlineReaders: number;
  totalVisits: string;
  totalVisitors: string;
};

function isCount(value: unknown) {
  return typeof value === "string" && /^\d+$/.test(value);
}

export async function readStats(signal: AbortSignal): Promise<Stats> {
  const response = await fetch("/api/v1/home/stats", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error(String(response.status));
  const data: Stats = await response.json();
  if (
    !Number.isSafeInteger(data.onlineReaders) ||
    data.onlineReaders < 0 ||
    !isCount(data.totalVisits) ||
    !isCount(data.totalVisitors)
  ) {
    throw new Error("Invalid traffic statistics");
  }
  return data;
}

export async function readTrend(range: Period["range"], signal: AbortSignal) {
  const response = await fetch(
    `/api/v1/admin/analytics/online-trend?range=${range}`,
    {
      cache: "no-store",
      signal,
    },
  );
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(String(response.status));
  const data: Trend = await response.json();
  if (
    data.range !== range ||
    !Number.isSafeInteger(data.intervalSeconds) ||
    data.intervalSeconds <= 0 ||
    !Array.isArray(data.samples) ||
    !data.samples.every(
      (point, index, points) =>
        Number.isSafeInteger(point?.time) &&
        (index === 0 || point.time > points[index - 1].time) &&
        Number.isSafeInteger(point.online) &&
        point.online >= 0,
    )
  ) {
    throw new Error("Invalid online trend");
  }
  return alignTrendTime(data, response.headers.get("Date"));
}

// 预览库的 timestamptz 被当作 UTC 解析。仅当实时点比 HTTP Date
// 超前整整 8 小时（允许跨一个采样槽）时校准，正常的 Unix 时间原样保留。
function alignTrendTime(trend: Trend, dateHeader: string | null): Trend {
  const latest = trend.samples.at(-1);
  if (!latest || !dateHeader) return trend;

  const serverTime = Date.parse(dateHeader);
  const offset = 8 * 60 * 60 * 1000;
  const age = serverTime - (latest.time - offset);
  if (!(age >= 0 && age < 2 * trend.intervalSeconds * 1000)) return trend;

  return {
    ...trend,
    samples: trend.samples.map(({ time, online }) => ({
      time: time - offset,
      online,
    })),
  };
}

export function clock(time: number, seconds = false) {
  return new Date(time).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
  });
}
