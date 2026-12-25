import { useState } from "react";
import {
  AdminError,
  beijingTime,
  errorMessage,
  languages,
  request,
  write,
  type Translation,
} from "./api";
import { Modal } from "./editor-dialogs";
import styles from "../admin.module.css";

export function Schedule({
  id,
  version,
  dirty,
  close,
  done,
}: {
  id: string;
  version: Translation;
  dirty: boolean;
  close: () => void;
  done: (result: Translation) => void;
}) {
  const { scheduledAt, language } = version;
  const [time, setTime] = useState(
    scheduledAt ? beijingTime(scheduledAt).replace(" ", "T") : "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(cancel: boolean) {
    if (busy) return;
    const date = new Date(time + ":00+08:00");
    if (!cancel && !(date.getTime() > Date.now())) {
      setError("请选择未来的发布时间。");
      return;
    }
    const path = "articles/" + id + "/translations/" + language + "/schedule";
    setBusy(true);
    try {
      const result = cancel
        ? await request<Translation>(path, { method: "DELETE" })
        : await write<Translation>(path, "PUT", {
            scheduledAt: date.toISOString(),
          });
      done(result);
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof AdminError && e.status === 409
          ? "当前版本已发布，请刷新后查看。"
          : e instanceof AdminError && e.status === 400
            ? "发布时间必须晚于当前时间。"
            : errorMessage(e),
      );
    }
  }
  return (
    <Modal
      title={languages[language] + "版定时发布"}
      close={busy ? undefined : close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        <fieldset disabled={busy} className="mt-5 grid min-w-0 gap-5">
          <label className={styles.field}>
            发布时间（北京时间）
            <input
              required
              type="datetime-local"
              className={styles.input}
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setError("");
              }}
            />
          </label>
          <p className="text-sm leading-6 text-ink-secondary">
            {dirty
              ? "请先保存当前版本及共用信息，再设置发布时间。"
              : "届时将自动发布该语言最新保存的草稿。若为首次发布，将通知订阅者。"}
          </p>
          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-4">
            {scheduledAt && (
              <button
                type="button"
                className={styles.action}
                onClick={() => submit(true)}
              >
                取消定时
              </button>
            )}
            <button className={styles.primary} disabled={dirty} type="submit">
              {scheduledAt ? "修改时间" : "确认定时"}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
