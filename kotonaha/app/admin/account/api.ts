import { useState, useEffect } from "react";
import { AdminError, request } from "../api";

export type Profile = {
  admin: { id: string; username: string };
  expiresAt: string;
};
export type Device = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};
export type Session = Device & { current: boolean; expiresAt: string };
export type Login = Device & { success: boolean };
export const loginUrl = "/admin/login?next=%2Fadmin%2Faccount";

export class AccountRateLimit extends AdminError {
  constructor(readonly seconds: number) {
    super(429);
  }
}

export function time(value: string) {
  return new Date(value).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" });
}

export function deviceName(agent: string | null) {
  if (!agent) return "未知设备";
  const browser = /Edg[A-Za-z]*\//.test(agent)
    ? "Edge"
    : /OPR\//.test(agent)
      ? "Opera"
      : /Firefox|FxiOS/.test(agent)
        ? "Firefox"
        : /Chrome|CriOS/.test(agent)
          ? "Chrome"
          : /Safari/.test(agent)
            ? "Safari"
            : "其他浏览器";
  const system = /Android/.test(agent)
    ? "Android"
    : /iPhone|iPad/.test(agent)
      ? "iOS"
      : /Windows/.test(agent)
        ? "Windows"
        : /Macintosh/.test(agent)
          ? "macOS"
          : /Linux/.test(agent)
            ? "Linux"
            : "";
  return [browser, system].filter(Boolean).join(" · ");
}

export function failure(e: unknown, action: string) {
  if (e instanceof AdminError) {
    switch (e.status) {
      case 401:
        return "当前登录已过期，请重新登录。";
      case 403:
        return "当前账号或请求来源无权操作。";
      case 404:
        return action + "接口暂不可用。";
      case 429:
        return "操作过于频繁，请稍后重试。";
    }
  }
  return action + "失败，请检查网络后重试。";
}

export function useAccountData<T>(path: string, label: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request<T>("auth/" + path, { signal })
      .then((value) => {
        if (!signal.aborted) setData(value);
      })
      .catch((e) => {
        if (signal.aborted) return;
        if (e instanceof AdminError && e.status === 401) {
          window.location.replace(loginUrl);
          return;
        }
        setError(failure(e, label));
      });
    return () => controller.abort();
  }, [path, label, version]);
  function refresh() {
    setData(undefined);
    setError("");
    setVersion((v) => v + 1);
  }
  return { data, error, refresh };
}

export async function updateAccount(
  path: string,
  method: "POST" | "DELETE",
  body?: { currentPassword: string; newPassword: string },
) {
  const res = await fetch("/api/v1/admin/auth/" + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (res.status === 429) {
    const seconds = Number(res.headers.get("Retry-After"));
    throw new AccountRateLimit(
      Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60,
    );
  }
  if (!res.ok) throw new AdminError(res.status);
  if ((await res.json()).success !== true)
    throw new Error("Unconfirmed account update");
}
