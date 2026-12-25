import { useState, type FormEvent } from "react";
import { AdminError, request, write } from "../api";
import controls from "../admin.module.css";
import styles from "./settings.module.css";

const endpoint = "subscriptions/smtp";
type Mail = {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  fromAddress: string;
};
type Status = { configured: false } | ({ configured: true } & Mail);
type Form = Omit<Mail, "port"> & { port: string; password: string };

export function readMail(signal: AbortSignal) {
  return request<Status>(endpoint, { signal });
}

function fields(settings: Status): Form {
  return settings.configured
    ? {
        host: settings.host,
        port: String(settings.port),
        secure: settings.secure,
        username: settings.username,
        fromAddress: settings.fromAddress,
        password: "",
      }
    : {
        host: "",
        port: "465",
        secure: true,
        username: "",
        fromAddress: "",
        password: "",
      };
}

const messages: Record<number, string> = {
  400: "请检查服务器、端口、发件邮箱和登录信息。",
  401: "登录已过期，请重新登录后重试。",
  403: "当前来源无权更改邮件设置。",
  502: "连接或认证失败，请检查服务器、加密方式和账号密码。",
  503: "尚未配置邮件服务，请先保存 SMTP 配置。",
};

export function MailForm({
  initial,
  onDirty,
  onBusy,
}: {
  initial: Status;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(() => fields(initial));
  const [pending, setPending] = useState<"test" | "save">();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expired, setExpired] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(fields(saved));

  function change(patch: Partial<Form>) {
    const next = { ...form, ...patch };
    setForm(next);
    onDirty(JSON.stringify(next) !== JSON.stringify(fields(saved)));
    setError("");
    setNotice("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.username.trim() || !form.host.trim()) {
      setError("请填写 SMTP 服务器和用户名。");
      return;
    }
    await run("save");
  }
  async function run(action: "save" | "test") {
    if (pending) return;
    setError("");
    setNotice("");
    setExpired(false);
    setPending(action);
    onBusy(true);
    try {
      if (action === "save") {
        const updated = await write<Status>(endpoint, "PUT", {
          host: form.host.trim(),
          port: Number(form.port),
          secure: form.secure,
          username: form.username.trim(),
          password: form.password,
          fromAddress: form.fromAddress.trim(),
        });
        if (!updated.configured) throw new Error("SMTP not configured");
        setSaved(updated);
        setForm(fields(updated));
        onDirty(false);
        setNotice("邮件设置已保存，可以测试连接。");
      } else {
        const result = await write<{ success: boolean }>(
          endpoint + "/test",
          "POST",
        );
        if (!result.success) throw new Error("SMTP test failed");
        setNotice("SMTP 连接及身份验证成功。");
      }
    } catch (error) {
      const status = error instanceof AdminError ? error.status : 0;
      setExpired(status === 401);
      setError(
        messages[status] ??
          (action === "save"
            ? "无法保存邮件设置，请检查网络后重试。"
            : "无法完成连接测试，请稍后重试。"),
      );
    } finally {
      setPending(undefined);
      onBusy(false);
    }
  }
  return (
    <form onSubmit={submit} autoComplete="off" className="mt-8">
      <div className={controls.toolbar}>
        <h2 className="text-xl font-semibold">发信服务器</h2>
        <span className={styles.hint}>
          {saved.configured ? "已配置 SMTP" : "尚未配置 SMTP"}
        </span>
      </div>
      <p className={styles.hint + " mt-2"}>
        用于发送订阅确认邮件和新文章通知。测试仅验证已保存的连接和账号，不会发送邮件。
      </p>
      <fieldset disabled={!!pending} className="min-w-0">
        <div className={styles.grid}>
          <label>
            SMTP 服务器
            <input
              className={controls.input}
              required
              maxLength={253}
              pattern="[A-Za-z0-9](?:(?:[A-Za-z0-9.]|-)*[A-Za-z0-9])?"
              title="填写服务器主机名，不含协议或端口"
              value={form.host}
              placeholder="smtp.example.com"
              onChange={(e) => change({ host: e.target.value })}
              spellCheck={false}
            />
          </label>
          <div className="grid grid-cols-[2fr_1fr] gap-5">
            <label>
              加密方式
              <select
                className={controls.input}
                value={form.secure ? "tls" : "starttls"}
                onChange={(e) => {
                  const secure = e.target.value === "tls";
                  const port = ["465", "587"].includes(form.port)
                    ? secure
                      ? "465"
                      : "587"
                    : form.port;
                  change({ secure, port });
                }}
              >
                <option value="tls">隐式 TLS</option>
                <option value="starttls">STARTTLS</option>
              </select>
            </label>
            <label>
              端口
              <input
                className={controls.input}
                required
                type="number"
                min={1}
                max={65535}
                step={1}
                value={form.port}
                onChange={(e) => change({ port: e.target.value })}
              />
            </label>
          </div>
          <label>
            用户名
            <input
              className={controls.input}
              required
              maxLength={254}
              value={form.username}
              onChange={(e) => change({ username: e.target.value })}
              autoComplete="off"
              spellCheck={false}
              placeholder="SMTP 登录名"
            />
          </label>
          <label>
            密码或授权码
            <input
              className={controls.input}
              required
              type="password"
              maxLength={1024}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => change({ password: e.target.value })}
              placeholder={
                saved.configured
                  ? "修改配置时请重新输入"
                  : "输入 SMTP 密码或授权码"
              }
            />
          </label>
          <label className={styles.full}>
            发件邮箱
            <input
              className={controls.input}
              required
              type="email"
              maxLength={254}
              value={form.fromAddress}
              onChange={(e) => change({ fromAddress: e.target.value })}
              placeholder="hello@example.com"
            />
          </label>
        </div>
        <div className={styles.actions}>
          <span className={styles.hint}>
            {dirty
              ? "有未保存的修改，请先保存再测试。"
              : saved.configured
                ? "已保存的密码不会回显。"
                : "保存后即可测试连接。"}
          </span>
          <div>
            {dirty && (
              <button
                type="button"
                className={controls.action}
                onClick={() => change(fields(saved))}
              >
                重置
              </button>
            )}
            <button
              type="button"
              className={controls.secondary}
              disabled={!saved.configured || dirty || !!pending}
              onClick={() => run("test")}
            >
              {pending === "test" ? "测试中…" : "测试连接"}
            </button>
            <button
              className={controls.primary}
              type="submit"
              disabled={!dirty || !!pending}
            >
              {pending === "save" ? "保存中…" : "保存设置"}
            </button>
          </div>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="mt-4 text-sm text-accent">
          {error}
        </p>
      )}
      {expired && (
        <a
          href="/admin/login"
          target="_blank"
          rel="noreferrer"
          className={controls.action}
        >
          重新登录 ↗
        </a>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm text-ink-secondary">
          {notice}
        </p>
      )}
    </form>
  );
}
