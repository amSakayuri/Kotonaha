"use client";

import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

const AUTH_API = "/api/v1/admin/auth";
const USERNAME_PATTERN = /^[A-Za-z0-9_.]{3,30}$/;

type ErrorCode =
  | "INVALID_REQUEST"
  | "INVALID_CREDENTIALS"
  | "ORIGIN_NOT_ALLOWED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR";

const MESSAGES: Record<ErrorCode, string> = {
  INVALID_REQUEST: "请求格式有误，请检查输入后重试。",
  INVALID_CREDENTIALS: "用户名或密码不正确。",
  ORIGIN_NOT_ALLOWED: "当前来源未被允许登录，请联系站点维护者。",
  RATE_LIMITED: "尝试次数过多，请稍后再试。",
  INTERNAL_ERROR: "服务暂时不可用，请稍后重试。",
  NETWORK_ERROR: "无法连接到服务器，请检查网络后重试。",
};

type FieldErrors = { username?: string; password?: string };

/** Only allow same-site relative paths as post-login destinations. */
function readNextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (
    next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\")
  ) {
    return next;
  }
  return "/admin";
}

function validate(username: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!username) errors.username = "请输入用户名。";
  else if (!USERNAME_PATTERN.test(username)) {
    errors.username = "用户名为 3–30 位字母、数字、下划线或点。";
  }
  if (!password) errors.password = "请输入密码。";
  else if ([...password].length > 128)
    errors.password = "密码不能超过 128 个字符。";
  return errors;
}

export function LoginForm() {
  const router = useRouter();
  const formId = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);

  // Already signed in → skip the form.
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${AUTH_API}/session`, {
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean } | null) => {
        if (data?.authenticated) router.replace(readNextPath());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [router]);

  // Rate-limit countdown.
  useEffect(() => {
    if (retryAfter <= 0) return;
    const timer = setTimeout(() => setRetryAfter((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [retryAfter]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || retryAfter > 0) return;

    const name = username.trim();
    const errors = validate(name, password);
    setFieldErrors(errors);
    setFormError(null);
    if (errors.username || errors.password) return;

    setPending(true);
    try {
      const res = await fetch(`${AUTH_API}/login`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, password }),
      });

      if (res.ok) {
        router.replace(readNextPath());
        return;
      }

      const body = (await res.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      const code = (body?.error?.code ?? "INTERNAL_ERROR") as ErrorCode;
      if (code === "RATE_LIMITED") {
        const seconds = Number(res.headers.get("Retry-After"));
        setRetryAfter(
          Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60,
        );
      }
      if (code === "INVALID_CREDENTIALS") setPassword("");
      setFormError(MESSAGES[code] ?? MESSAGES.INTERNAL_ERROR);
      setPending(false);
    } catch {
      setFormError(MESSAGES.NETWORK_ERROR);
      setPending(false);
    }
  }

  const locked = retryAfter > 0;
  const errorId = `${formId}-error`;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-describedby={formError ? errorId : undefined}
    >
      <Field
        id={`${formId}-username`}
        label="用户名"
        index="01"
        error={fieldErrors.username}
      >
        <input
          id={`${formId}-username`}
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={30}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          aria-invalid={fieldErrors.username ? true : undefined}
          aria-describedby={
            fieldErrors.username ? `${formId}-username-error` : undefined
          }
          className={inputClass(Boolean(fieldErrors.username))}
          autoFocus
        />
      </Field>

      <Field
        id={`${formId}-password`}
        label="密码"
        index="02"
        error={fieldErrors.password}
        action={
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="font-ui-sm text-[13px] text-ink-tertiary transition-colors duration-[120ms] hover:text-ink"
            aria-pressed={showPassword}
          >
            {showPassword ? "隐藏" : "显示"}
          </button>
        }
      >
        <input
          id={`${formId}-password`}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={
            fieldErrors.password ? `${formId}-password-error` : undefined
          }
          className={inputClass(Boolean(fieldErrors.password))}
        />
      </Field>

      <p
        id={errorId}
        role="alert"
        aria-live="assertive"
        className="min-h-[1.5em] text-[14px] leading-[1.5] text-accent"
      >
        {formError}
        {locked && (
          <span className="ml-2 font-mono text-[12px]">{retryAfter}s</span>
        )}
      </p>

      <button
        type="submit"
        disabled={pending || locked}
        className="group mt-6 flex h-11 w-full items-center justify-between rounded-[4px] bg-ink px-4 text-[15px] font-medium text-paper transition-opacity duration-[240ms] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span>{pending ? "登录中" : "登录"}</span>
        <span
          aria-hidden
          className={
            pending
              ? "breath font-mono"
              : "font-mono transition-transform duration-[240ms] ease-[var(--ease-out)] group-enabled:group-hover:translate-x-1"
          }
        >
          {pending ? "···" : "→"}
        </span>
      </button>
    </form>
  );
}

function inputClass(invalid: boolean) {
  return [
    "block w-full bg-transparent py-2 text-[17px] leading-[1.6] text-ink outline-none",
    "border-b transition-colors duration-[240ms]",
    "placeholder:text-ink-tertiary focus-visible:outline-none",
    invalid
      ? "border-accent"
      : "border-rule hover:border-ink-tertiary focus:border-ink",
  ].join(" ");
}

function Field({
  id,
  label,
  index,
  error,
  action,
  children,
}: {
  id: string;
  label: string;
  index: string;
  error?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mb-8">
      <div className="mb-1 flex items-baseline justify-between">
        <label htmlFor={id} className="text-[14px] text-ink-secondary">
          <span className="mr-3 font-mono text-[12px] tracking-[0.04em] text-ink-tertiary">
            {index}
          </span>
          {label}
        </label>
        {action}
      </div>
      {children}
      <p
        id={`${id}-error`}
        className="mt-2 min-h-[1.25em] text-[14px] leading-[1.5] text-accent"
      >
        {error}
      </p>
    </div>
  );
}
