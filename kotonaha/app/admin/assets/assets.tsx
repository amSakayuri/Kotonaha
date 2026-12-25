"use client";

import { useState, useEffect, useLayoutEffect } from "react";
import { AdminError, request } from "../api";
import { AdminShell } from "../admin-shell";
import styles from "../admin.module.css";
import { Library } from "./library";
import { errorText } from "./api";

export function Assets({ blogName }: { blogName: string }) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useLayoutEffect(() => () => setUsername(""), []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request<{ admin: { username: string } }>("auth/me", { signal })
      .then(({ admin }) => {
        if (!signal.aborted) setUsername(admin.username);
      })
      .catch((e) => {
        if (signal.aborted) return;
        if (e instanceof AdminError && e.status === 401)
          window.location.replace("/admin/login?next=%2Fadmin%2Fassets");
        else setError(errorText(e));
      });
    return () => controller.abort();
  }, [retry]);
  if (!username)
    return (
      <main className="m-auto p-6 text-center text-sm">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className={styles.action}
              onClick={() => {
                setError("");
                setRetry((v) => v + 1);
              }}
            >
              重试
            </button>
          </>
        ) : (
          "正在验证登录状态…"
        )}
      </main>
    );
  return (
    <AdminShell blogName={blogName} username={username} section="assets">
      <Library />
    </AdminShell>
  );
}
