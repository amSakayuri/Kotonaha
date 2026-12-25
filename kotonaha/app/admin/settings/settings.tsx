"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { AdminShell } from "../admin-shell";
import { AdminError, request } from "../api";
import controls from "../admin.module.css";
import { SiteForm, readSite } from "./site-form";
import { MailForm, readMail } from "./mail-form";
import Link from "next/link";

const panels = { home: "基本信息", about: "关于页面", mail: "邮件订阅" };
type Panel = keyof typeof panels;
type Admin = { id: string; username: string };

async function readAdmin(signal: AbortSignal) {
  const { admin } = await request<{ admin: Admin }>("auth/me", { signal });
  return admin;
}

function Load<T>({
  read,
  label,
  children,
}: {
  read: (signal: AbortSignal) => Promise<T>;
  label: string;
  children: (value: T) => ReactNode;
}) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof AdminError && error.status === 401) {
          window.location.replace("/admin/login?next=%2Fadmin%2Fsettings");
          return;
        }
        setFailed(true);
      });
    return () => controller.abort();
  }, [read, attempt]);
  if (failed)
    return (
      <div role="alert" className="py-16 text-center">
        <p className="text-sm text-ink-secondary">
          无法读取{label}，请检查网络后重试。
        </p>
        <button
          className={controls.action}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          重试
        </button>
      </div>
    );
  if (data === undefined)
    return (
      <p role="status" className="py-16 text-center text-ink-secondary">
        正在读取{label}…
      </p>
    );
  return children(data);
}

export function Settings({ blogName }: { blogName: string }) {
  // Next.js 会保留隐藏路由的表单。离开后清空设置页，避免保留 SMTP 密码。
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((n) => n + 1), []);
  return (
    <Load key={generation} read={readAdmin} label="管理员信息">
      {(admin) => <SettingsContent blogName={blogName} admin={admin} />}
    </Load>
  );
}

function SettingsContent({
  admin,
  blogName,
}: {
  admin: Admin;
  blogName: string;
}) {
  const [panel, setPanel] = useState<Panel>(() =>
    window.location.hash === "#mail" ? "mail" : "home",
  );
  const [name, setName] = useState(blogName);
  const loadSite = useCallback(async (signal: AbortSignal) => {
    const site = await readSite(signal);
    if (!signal.aborted) setName(site.home.blogName);
    return site;
  }, []);
  const [dirty, setDirty] = useState({
    home: false,
    about: false,
    mail: false,
  });
  const [busy, setBusy] = useState(false);
  const hasChanges = Object.values(dirty).some(Boolean);
  function mark(key: Panel, changed: boolean) {
    setDirty((previous) => ({ ...previous, [key]: changed }));
  }
  useEffect(() => {
    if (!hasChanges && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges, busy]);
  function canLeave() {
    return (
      !busy && (!hasChanges || window.confirm("还有未保存的设置，确定离开吗？"))
    );
  }
  return (
    <AdminShell
      username={admin.username}
      blogName={name}
      section="settings"
      canLeave={canLeave}
    >
      <header className={controls.header}>
        <h1>站点设置</h1>
        <Link
          className={controls.action}
          href="/admin/account"
          onNavigate={(event) => {
            if (!canLeave()) event.preventDefault();
          }}
        >
          账户设置 →
        </Link>
      </header>
      <div
        role="group"
        aria-label="设置分类"
        className="mt-6 flex gap-5 border-b border-rule sm:mt-8 sm:gap-8"
      >
        {(Object.keys(panels) as Panel[]).map((key) => (
          <button
            type="button"
            key={key}
            className={controls.tab + " relative"}
            aria-pressed={key === panel}
            disabled={busy}
            onClick={() => setPanel(key)}
          >
            {panels[key]}
            {dirty[key] && (
              <span className="absolute top-2 -right-2 size-1.5 rounded-full bg-accent">
                <span className="sr-only">未保存</span>
              </span>
            )}
          </button>
        ))}
      </div>
      <div hidden={panel === "mail"}>
        <Load read={loadSite} label="站点设置">
          {(data) =>
            (["home", "about"] as const).map((key) => (
              <div key={key} hidden={panel !== key}>
                <SiteForm
                  initial={data[key]}
                  adminId={admin.id}
                  onDirty={(value) => mark(key, value)}
                  onBusy={setBusy}
                  onNameChange={setName}
                />
              </div>
            ))
          }
        </Load>
      </div>
      <div hidden={panel !== "mail"}>
        <Load read={readMail} label="邮件订阅配置">
          {(data) => (
            <MailForm
              initial={data}
              onDirty={(value) => mark("mail", value)}
              onBusy={setBusy}
            />
          )}
        </Load>
      </div>
    </AdminShell>
  );
}
