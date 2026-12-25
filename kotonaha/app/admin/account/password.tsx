import { useEffect, useState, type FormEvent } from "react";
import { AdminError } from "../api";
import { AccountRateLimit, failure, updateAccount } from "./api";
import styles from "../admin.module.css";

export function Password({
  username,
  busy,
  setBusy,
  onEnd,
}: {
  username: string;
  busy: boolean;
  setBusy: (v: boolean) => void;
  onEnd: (message: string) => void;
}) {
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState(0);
  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setTimeout(() => setRetryAfter((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [retryAfter]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || retryAfter) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = String(values.get("currentPassword") ?? "");
    const newPassword = String(values.get("newPassword") ?? "");
    if (!currentPassword || [...currentPassword].length > 128)
      return setError("请检查当前密码。");
    if ([...newPassword].length < 8 || [...newPassword].length > 128)
      return setError("新密码需要 8 至 128 个字符。");
    if (newPassword.normalize("NFKC") === currentPassword.normalize("NFKC"))
      return setError("新密码不能与当前密码相同。");
    if (newPassword !== values.get("confirm"))
      return setError("两次输入的新密码不一致。");
    setBusy(true);
    setError("");
    try {
      await updateAccount("change-password", "POST", {
        currentPassword,
        newPassword,
      });
      form.reset();
      onEnd("密码已更新，所有登录会话已退出。");
    } catch (e) {
      if (e instanceof AdminError && e.status === 401) {
        form.reset();
        onEnd("当前登录已过期，请重新登录。");
        return;
      }
      if (e instanceof AccountRateLimit) {
        setRetryAfter(e.seconds);
        return;
      }
      setError(
        e instanceof AdminError && e.status === 400
          ? "当前密码不正确或新密码不符合要求。"
          : failure(e, "修改密码"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mt-8 max-w-xl" onSubmit={submit}>
      <h2 className="text-xl font-semibold">修改密码</h2>
      <p className="mt-2 text-sm leading-6 text-ink-secondary">
        修改成功后，所有设备均需重新登录，包括当前设备。
      </p>
      <input
        hidden
        readOnly
        value={username}
        autoComplete="username"
        name="username"
      />
      <fieldset disabled={busy} className="mt-7 grid min-w-0 gap-6">
        <PasswordInput label="当前密码" name="currentPassword" />
        <PasswordInput label="新密码" name="newPassword" />
        <PasswordInput label="确认新密码" name="confirm" />
        {error && (
          <p role="alert" className="text-sm text-accent">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            className={styles.primary}
            disabled={retryAfter > 0}
          >
            {busy
              ? "正在修改…"
              : retryAfter
                ? `请求过于频繁，${retryAfter} 秒后重试`
                : "确认修改密码"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function PasswordInput({ label, name }: { label: string; name: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="text-sm text-ink-secondary" htmlFor={name}>
        {label}
      </label>
      <div className="flex items-center gap-2 border-b border-rule focus-within:border-accent">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          required
          placeholder={name === "newPassword" ? "8 至 128 个字符" : undefined}
          autoComplete={
            name === "currentPassword" ? "current-password" : "new-password"
          }
          spellCheck={false}
          autoCapitalize="none"
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base focus:outline-none"
        />
        <button
          type="button"
          className={styles.action}
          aria-label={(visible ? "隐藏" : "显示") + label}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "隐藏" : "显示"}
        </button>
      </div>
    </div>
  );
}
