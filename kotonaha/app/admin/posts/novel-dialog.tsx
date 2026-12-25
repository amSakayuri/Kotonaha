import { useEffect, useRef, useState, type FormEvent } from "react";
import { write, type Novel, errorMessage } from "./api";
import styles from "../admin.module.css";

export function NovelDialog({
  book,
  onClose,
  onSaved,
}: {
  book?: Novel;
  onClose: () => void;
  onSaved: (book: Novel) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const titleZh = String(form.get("titleZh")).trim();
    if (!titleZh) {
      setError("请填写小说中文名。");
      return;
    }
    setBusy(true);
    try {
      const saved = await write<Novel>(
        book ? "novels/" + book.id : "novels",
        book ? "PUT" : "POST",
        {
          titleZh,
          titleEn: String(form.get("titleEn")).trim() || null,
          description: String(form.get("description")).trim() || null,
        },
      );
      onSaved(saved);
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <dialog
      className={styles.dialog}
      ref={ref}
      aria-labelledby="novel-title"
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <h2 id="novel-title">{book ? "编辑小说信息" : "新建小说"}</h2>
        <fieldset className="mt-6 grid gap-4" disabled={busy}>
          <label className={styles.field}>
            中文名
            <input
              required
              name="titleZh"
              className={styles.input}
              maxLength={240}
              defaultValue={book?.titleZh}
            />
          </label>
          <label className={styles.field}>
            英文名（选填）
            <input
              name="titleEn"
              className={styles.input}
              maxLength={240}
              defaultValue={book?.titleEn ?? ""}
            />
          </label>
          <label className={styles.field}>
            简介（选填）
            <textarea
              name="description"
              rows={4}
              className={styles.input + " mt-2 resize-y"}
              maxLength={1000}
              defaultValue={book?.description ?? ""}
            />
          </label>
          {book && (
            <p className="text-sm text-ink-secondary">
              保存后，整部小说的信息会同步更新。
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-4">
            <button className={styles.action} type="button" onClick={onClose}>
              取消
            </button>
            <button className={styles.primary} type="submit">
              {busy ? "保存中" : book ? "保存信息" : "创建并选用"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
