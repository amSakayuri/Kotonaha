import { useRef, useEffect, useState } from "react";
import styles from "../admin.module.css";
import { validUrl } from "../projects/api";
import { type Picture, removeAsset, errorText, markdownImage } from "./api";

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

export function Thumbnail({
  image,
  large = false,
}: {
  image: Picture;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !validUrl(image.url))
    return <span className="m-auto text-sm text-ink-tertiary">无法预览</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 保留原图地址，支持任意 HTTPS 图床和动态上传路径。
    <img
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      src={image.url}
      onError={() => setFailed(true)}
      className={
        large
          ? "max-h-[44dvh] w-full object-contain"
          : "size-full object-contain"
      }
    />
  );
}

export function PictureDialog({
  image,
  onClose,
  onDeleted,
  onPick,
}: {
  image: Picture;
  onClose: () => void;
  onDeleted: () => void;
  onPick?: (value: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setManual("");
      setMessage("已复制。");
    } catch {
      setManual(value);
      setMessage("请手动复制下方内容。");
    }
  }
  async function remove() {
    if (!("id" in image) || busy || image.usageCount !== 0) return;
    setBusy(true);
    try {
      await removeAsset(image.id);
      onDeleted();
    } catch (e) {
      setMessage(errorText(e));
      setConfirm(false);
      setBusy(false);
    }
  }
  const valid = validUrl(image.url);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      style={{ width: "min(42rem, calc(100% - 32px))" }}
      aria-labelledby="picture-name"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className={styles.header}>
        <h2 id="picture-name" className="min-w-0 flex-1 wrap-anywhere">
          {image.name}
        </h2>
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={onClose}
        >
          关闭
        </button>
      </div>
      <div className="my-4 flex min-h-32 bg-paper-sunken">
        <Thumbnail image={image} large />
      </div>
      <p className="text-sm leading-6 wrap-anywhere text-ink-secondary">
        {"id" in image
          ? [
              image.mimeType,
              sizeLabel(image.size),
              new Date(image.createdAt).toLocaleString("zh-CN"),
              image.usageCount + " 处引用",
            ].join(" · ")
          : image.sources.join("、")}
      </p>
      {valid && (
        <a
          className="mt-2 block font-mono text-xs wrap-anywhere text-ink-tertiary hover:text-accent"
          href={image.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {image.url} ↗
        </a>
      )}
      {confirm ? (
        <div className="mt-5">
          <p className="text-sm text-accent">
            确定永久删除此图片吗？站外使用的链接也会失效。
          </p>
          <div className="mt-3 flex justify-end gap-4">
            <button
              type="button"
              className={styles.action}
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              取消
            </button>
            <button
              type="button"
              className={styles.primary + " " + styles.destructive}
              disabled={busy}
              onClick={remove}
            >
              确认删除
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button
            type="button"
            className={styles.action}
            disabled={!valid}
            onClick={() =>
              copy(new URL(image.url, window.location.origin).href)
            }
          >
            复制地址
          </button>
          <button
            type="button"
            className={styles.action}
            disabled={!valid}
            onClick={() => copy(markdownImage(image))}
          >
            复制 Markdown
          </button>
          {onPick ? (
            <button
              type="button"
              className={styles.primary + " ml-auto"}
              disabled={!valid}
              onClick={() => onPick(markdownImage(image))}
            >
              插入正文
            </button>
          ) : (
            "id" in image && (
              <button
                type="button"
                className={styles.action + " ml-auto"}
                disabled={image.usageCount !== 0}
                onClick={() => {
                  setMessage("");
                  setManual("");
                  setConfirm(true);
                }}
              >
                {image.usageCount ? "引用中，无法删除" : "删除"}
              </button>
            )
          )}
        </div>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-accent">
          {message}
        </p>
      )}
      {manual && (
        <input
          readOnly
          aria-label="手动复制"
          className={styles.input + " w-full"}
          value={manual}
          onFocus={(e) => e.target.select()}
        />
      )}
    </dialog>
  );
}
