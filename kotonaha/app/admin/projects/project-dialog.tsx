import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "../admin.module.css";
import { ProjectImage } from "./project-image";
import {
  deleteProject,
  errorMessage,
  saveDetails,
  saveLink,
  validUrl,
  type Fields,
  type RecordData,
} from "./api";

export type Action =
  | { type: "create"; item?: undefined }
  | { type: "edit" | "delete"; item: RecordData };

function ImageField({
  label,
  name,
  initial = "",
}: {
  label: string;
  name: string;
  initial?: string;
}) {
  const [url, setUrl] = useState(initial);
  return (
    <label className={styles.field}>
      {label}
      <span className="flex items-center gap-3">
        <input
          name={name}
          required
          defaultValue={initial}
          placeholder="/image.webp 或 https://…"
          maxLength={2048}
          className={styles.input}
          onBlur={(e) => setUrl(e.target.value.trim())}
        />
        {validUrl(url) && (
          <ProjectImage
            key={url}
            src={url}
            className="h-10 w-14 shrink-0 rounded border border-rule object-contain"
          />
        )}
      </span>
    </label>
  );
}

export function ProjectDialog({
  action,
  onClose,
}: {
  action: Action;
  onClose: (message?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState<RecordData>();
  const item = partial ?? action.item;
  const removing = action.type === "delete";
  const title = removing ? "删除项目" : item ? "编辑项目" : "新增项目";

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function cancel() {
    if (!busy)
      onClose(partial ? "项目信息已保存，链接未确认更新。" : undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    setError("");
    setBusy(true);
    try {
      if (action.type === "delete") {
        await deleteProject(action.item.id);
        onClose("项目已删除。");
        return;
      }
      const fields: Fields = {
        nameZh: value("nameZh") || null,
        nameEn: value("nameEn") || null,
        description: value("description"),
        descriptionEn: value("descriptionEn") || null,
        logoUrl: value("logoUrl"),
        coverImageUrl: value("coverImageUrl"),
      };
      const link = value("projectUrl") || null;
      if (!fields.description) return setError("请填写中文简介。");
      if (!validUrl(fields.logoUrl) || !validUrl(fields.coverImageUrl))
        return setError(
          "图片请使用以 / 开头的站内路径或不含账号密码的 HTTPS 地址。",
        );
      if (link && !validUrl(link, true))
        return setError(
          "项目链接请使用站内路径或不含账号密码的 HTTP、HTTPS 地址。",
        );

      const changed =
        !item ||
        (Object.keys(fields) as (keyof Fields)[]).some(
          (key) => item[key] !== fields[key],
        );
      const saved = changed ? await saveDetails(fields, item?.id) : item;
      // 链接独立写入。保留已创建的 ID，重试时只提交未保存的部分。
      if (link !== saved.projectUrl || partial) {
        try {
          await saveLink(saved.id, link);
        } catch (e) {
          setPartial(saved);
          setError("项目信息已保存，链接更新失败。" + errorMessage(e));
          return;
        }
      }
      onClose(action.type === "create" ? "项目已创建。" : "项目已更新。");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="project-title"
      className={styles.dialog}
      style={removing ? undefined : { width: "min(40rem, calc(100% - 32px))" }}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="project-title">{title}</h2>
        <fieldset disabled={busy} className="mt-6 grid min-w-0 gap-4">
          {removing ? (
            <p className="text-sm leading-7 wrap-anywhere text-ink-secondary">
              确定永久删除「
              {action.item.nameZh ||
                action.item.nameEn ||
                action.item.description.slice(0, 50)}
              」吗？删除后项目将从前台移除，无法恢复。
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={styles.field}>
                  中文名称（选填）
                  <input
                    className={styles.input}
                    name="nameZh"
                    maxLength={120}
                    defaultValue={item?.nameZh ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  英文名称（选填）
                  <input
                    className={styles.input}
                    name="nameEn"
                    maxLength={120}
                    defaultValue={item?.nameEn ?? ""}
                  />
                </label>
              </div>
              <label className={styles.field}>
                中文简介
                <textarea
                  required
                  className={styles.input + " mt-2 resize-y"}
                  rows={3}
                  maxLength={500}
                  name="description"
                  defaultValue={item?.description}
                />
              </label>
              <label className={styles.field}>
                英文简介（选填）
                <textarea
                  className={styles.input + " mt-2 resize-y"}
                  placeholder="留空时显示中文简介"
                  rows={3}
                  maxLength={500}
                  name="descriptionEn"
                  defaultValue={item?.descriptionEn ?? ""}
                />
              </label>
              <ImageField
                label="项目图标"
                name="logoUrl"
                initial={item?.logoUrl}
              />
              <ImageField
                label="项目封面"
                name="coverImageUrl"
                initial={item?.coverImageUrl}
              />
              <label className={styles.field}>
                项目链接（选填）
                <input
                  name="projectUrl"
                  className={styles.input}
                  maxLength={2048}
                  defaultValue={item?.projectUrl ?? ""}
                  placeholder="留空时不显示跳转链接"
                />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-accent">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-4">
            <button type="button" className={styles.action} onClick={cancel}>
              {partial ? "关闭" : "取消"}
            </button>
            <button
              type="submit"
              className={
                styles.primary + (removing ? " " + styles.destructive : "")
              }
            >
              {busy
                ? "处理中…"
                : removing
                  ? "确认删除"
                  : item
                    ? "保存更改"
                    : "创建项目"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
