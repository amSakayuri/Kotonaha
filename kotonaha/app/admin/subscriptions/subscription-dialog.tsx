import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AdminError } from "../api";
import controls from "../admin.module.css";
import {
  categories,
  statuses,
  deleteSubscription,
  saveSubscription,
  invite,
  errorMessage,
  type Fields,
  type Subscription,
} from "./api";

export type Action =
  { type: "create" } | { type: "edit" | "delete"; item: Subscription };

const titles = { create: "新增订阅", edit: "编辑订阅", delete: "删除订阅？" };

export function SubscriptionDialog({
  action,
  email,
  category,
  onClose,
  onSaved,
}: {
  action: Action;
  email: string;
  category: Fields["category"];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const current = action.type === "create" ? undefined : action.item;
  const deleting = action.type === "delete";
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [fields, setFields] = useState<Fields>({
    email: current?.email ?? email,
    category: current?.category ?? category,
    status: current?.status ?? "pending",
  });
  const [send, setSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const address = fields.email.trim().toLowerCase();
  const identityChanged =
    current &&
    (address !== current.email || fields.category !== current.category);
  const unchanged =
    current && !identityChanged && fields.status === current.status;
  const resetsLinks =
    identityChanged ||
    (current?.status === "confirmed" && fields.status === "pending");

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  function change(patch: Partial<Fields>) {
    const next = { ...fields, ...patch };
    // 更换收件人或分类时，不沿用原订阅的确认状态。
    if (current && !patch.status) {
      next.status =
        next.email.trim().toLowerCase() === current.email &&
        next.category === current.category
          ? current.status
          : "pending";
    }
    if (next.status !== "pending") setSend(false);
    setFields(next);
    setError("");
    setExpired(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (!deleting && unchanged)) return;
    setBusy(true);
    setError("");
    setExpired(false);
    try {
      const values = { ...fields, email: address };
      if (action.type === "delete") {
        await deleteSubscription(action.item.id);
        onSaved("已删除这条订阅。");
      } else if (send) {
        await invite(values);
        onSaved("订阅申请已受理，已确认的邮箱无需重复确认。");
      } else {
        await saveSubscription(values, current?.id);
        onSaved(current ? "订阅已更新。" : "订阅已添加。");
      }
    } catch (error) {
      if (current && error instanceof AdminError && error.status === 404) {
        onSaved("该订阅已不存在，已重新查询名单。");
        return;
      }
      setBusy(false);
      setExpired(error instanceof AdminError && error.status === 401);
      setError(errorMessage(error, send ? "invite" : action.type));
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={controls.dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <h2 id={titleId}>{titles[action.type]}</h2>
        <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-5">
          {deleting ? (
            <div className="grid gap-3">
              <p className="font-medium wrap-anywhere">{fields.email}</p>
              <p className="text-sm leading-6 text-ink-secondary">
                将永久删除该邮箱的「{categories[fields.category]}
                」订阅及其邮件投递记录，其他分类不受影响。此操作无法撤销。
              </p>
            </div>
          ) : (
            <>
              <label className={controls.field}>
                邮箱地址
                <input
                  type="email"
                  required
                  minLength={3}
                  maxLength={254}
                  autoComplete="off"
                  className={controls.input}
                  value={fields.email}
                  placeholder="reader@example.com"
                  onChange={(event) => change({ email: event.target.value })}
                />
              </label>
              <label className={controls.field}>
                订阅分类
                <select
                  className={controls.input}
                  value={fields.category}
                  onChange={(event) =>
                    change({
                      category: event.target.value as Fields["category"],
                    })
                  }
                >
                  <option value="technical">文章（即时、杂谈）</option>
                  <option value="literary">作品（小说、散文）</option>
                </select>
              </label>
              <label className={controls.field}>
                确认状态
                <select
                  className={controls.input}
                  value={fields.status}
                  onChange={(event) =>
                    change({ status: event.target.value as Fields["status"] })
                  }
                >
                  {Object.entries(statuses).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-2 text-sm leading-6 text-ink-secondary">
                {!current && fields.status === "pending" && (
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent"
                      checked={send}
                      onChange={(event) => {
                        setSend(event.target.checked);
                        setError("");
                        setExpired(false);
                      }}
                    />
                    发送确认邮件
                  </label>
                )}
                {send ? (
                  <p>收件人确认后订阅生效。5 分钟内重复申请不会重发邮件。</p>
                ) : fields.status === "confirmed" ? (
                  <p>
                    已确认的订阅会收到新内容通知。请确保收件人已同意订阅此分类。
                  </p>
                ) : (
                  <p>待确认的订阅不会收到新内容通知，保存时不发送邮件。</p>
                )}
                {resetsLinks && (
                  <p className="text-accent">
                    保存后，原确认和退订链接将失效，尚未发送的通知会取消。
                  </p>
                )}
                {current && (
                  <p className="font-mono text-xs wrap-anywhere">
                    ID {current.id}
                  </p>
                )}
              </div>
            </>
          )}
          {error && (
            <p className="text-sm text-accent" role="alert">
              {error}
            </p>
          )}
          {expired && (
            <a
              className="text-sm underline"
              href="/admin/login"
              target="_blank"
              rel="noreferrer"
            >
              在新标签页登录 ↗
            </a>
          )}
          <div className="flex justify-end gap-5">
            <button type="button" className={controls.action} onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              disabled={!deleting && unchanged}
              className={
                deleting
                  ? controls.primary + " " + controls.destructive
                  : controls.primary
              }
            >
              {busy
                ? "处理中…"
                : deleting
                  ? "确认删除"
                  : send
                    ? "申请并发送"
                    : current
                      ? "保存更改"
                      : "添加订阅"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
