import { useState } from "react";
import { AdminError, request, write } from "../api";
import { WritingArea } from "../writing-area";
import controls from "../admin.module.css";
import styles from "./settings.module.css";

type Home = {
  blogName: string;
  ownerName: string;
  avatarUrl: string;
  introductionMarkdown: string;
};
type About = { aboutMarkdown: string };
type SiteData = Home | About;

type Site = Omit<Home, "avatarUrl"> & About & { avatarUrl: string | null };
const endpoint = "site/settings";

function splitSite({
  blogName,
  ownerName,
  avatarUrl,
  introductionMarkdown,
  aboutMarkdown,
}: Site) {
  return {
    home: {
      blogName,
      ownerName,
      avatarUrl: avatarUrl ?? "",
      introductionMarkdown,
    },
    about: { aboutMarkdown },
  };
}

export async function readSite(signal: AbortSignal) {
  return splitSite(await request<Site>(endpoint, { signal }));
}

function validAvatar(value: string) {
  if (!value) return true;
  if (/[\\\s]/u.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (!value.startsWith("https://") || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}

function restore(key: string, initial: SiteData) {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      stored &&
      typeof stored === "object" &&
      Object.keys(initial).every((field) => typeof stored[field] === "string")
    ) {
      return Object.fromEntries(
        Object.keys(initial).map((field) => [field, stored[field]]),
      ) as SiteData;
    }
  } catch {
    // 禁用本地存储时，仍可读写站点设置。
  }
  return initial;
}

function changes(data: SiteData, original: SiteData) {
  const previous: Record<string, string> = original;
  return Object.fromEntries(
    Object.entries(data).filter(([name, value]) => previous[name] !== value),
  );
}

function validate(data: SiteData) {
  if ("blogName" in data) {
    if (!data.blogName.trim()) return "请填写博客名称。";
    if ([...data.blogName].length > 120 || [...data.ownerName].length > 120)
      return "博客名称和博主名称各最多 120 个字符。";
    if ([...data.avatarUrl].length > 2048) return "头像地址最多 2048 个字符。";
    if (!validAvatar(data.avatarUrl.trim()))
      return "头像地址须为站内路径或不含账号和密码的 HTTPS 链接。";
  }
  const markdown =
    "blogName" in data ? data.introductionMarkdown : data.aboutMarkdown;
  if ([...markdown].length > 250000) return "Markdown 正文最多 250000 个字符。";
  if (markdown.includes("\0")) return "请移除正文中的空字符。";
}

const messages: Record<number, string> = {
  400: "请检查名称、头像地址及 Markdown 内容。",
  401: "登录已过期，请重新登录后重试。",
  403: "当前来源无权更改站点设置。",
  413: "提交的内容过大，请缩短后重试。",
};

export function SiteForm({
  initial,
  adminId,
  onDirty,
  onBusy,
  onNameChange,
}: {
  initial: SiteData;
  adminId: string;
  onDirty: (value: boolean) => void;
  onBusy: (value: boolean) => void;
  onNameChange: (name: string) => void;
}) {
  const panel = "blogName" in initial ? "home" : "about";
  const key = "kotonaha.settings." + adminId + "." + panel;
  const [site, setSite] = useState(initial);
  const [saved, setSaved] = useState(() => restore(key, initial));
  const [data, setData] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const dirty = Object.keys(changes(data, saved)).length > 0;
  const hasDraft = Object.keys(changes(saved, site)).length > 0;
  const patch = changes(data, site);
  const canSave = Object.keys(patch).length > 0;
  function change(next: SiteData) {
    setData(next);
    onDirty(Object.keys(changes(next, saved)).length > 0);
    setError("");
    setNote("");
    setExpired(false);
  }

  function saveDraft() {
    setError("");
    setNote("");
    try {
      if (canSave) localStorage.setItem(key, JSON.stringify(data));
      else localStorage.removeItem(key);
      setSaved(data);
      onDirty(false);
      setNote(
        canSave ? "草稿已保存到此浏览器，站点尚未更新。" : "已清除本机草稿。",
      );
    } catch {
      setError("无法保存草稿，请检查浏览器的存储设置。");
    }
  }

  function showSite(value: SiteData, message: string) {
    setSite(value);
    setData(value);
    setSaved(value);
    onDirty(false);
    setNote(message);
    setError("");
    setExpired(false);
    try {
      localStorage.removeItem(key);
    } catch {
      if (hasDraft) setError("本机草稿未能清除，请检查浏览器的存储设置。");
    }
  }

  async function save() {
    if (!canSave || busy) return;
    setNote("");
    setExpired(false);
    const issue = validate(data);
    setError(issue ?? "");
    if (issue) return;
    setBusy(true);
    onBusy(true);
    try {
      const updated = splitSite(await write<Site>(endpoint, "PUT", patch));
      onNameChange(updated.home.blogName);
      showSite(updated[panel], "已保存到站点，公开页面可能稍后更新。");
    } catch (error) {
      const status = error instanceof AdminError ? error.status : 0;
      setExpired(status === 401);
      setError(messages[status] ?? "无法保存站点设置，请检查网络后重试。");
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  function reset() {
    if (window.confirm("确定放弃本页修改和本机草稿，恢复站点内容吗？"))
      showSite(site, "已恢复站点内容。");
  }

  return (
    <fieldset disabled={busy} className="min-w-0">
      {"blogName" in data ? (
        <>
          <div className={styles.grid}>
            <label>
              博客名称
              <input
                className={controls.input}
                required
                value={data.blogName}
                onChange={(e) => change({ ...data, blogName: e.target.value })}
              />
            </label>
            <label>
              博主名称
              <input
                className={controls.input}
                value={data.ownerName}
                onChange={(e) => change({ ...data, ownerName: e.target.value })}
                placeholder="公开显示的名字"
              />
            </label>
            <label className={styles.full}>
              头像地址
              <input
                className={controls.input}
                value={data.avatarUrl}
                onChange={(e) => change({ ...data, avatarUrl: e.target.value })}
                placeholder="/images/owner.webp"
                spellCheck={false}
              />
              <small>支持站内路径或 HTTPS 图片链接，留空可隐藏头像。</small>
            </label>
          </div>
          <div className={styles.intro}>
            <WritingArea
              label="首页简介 · Markdown"
              markdown={data.introductionMarkdown}
              onChange={(introductionMarkdown) =>
                change({ ...data, introductionMarkdown })
              }
            />
          </div>
        </>
      ) : (
        <div className="mt-7">
          <WritingArea
            label="关于页正文 · Markdown"
            markdown={data.aboutMarkdown}
            onChange={(aboutMarkdown) => change({ aboutMarkdown })}
          />
        </div>
      )}
      <div className={styles.actions}>
        <span className={styles.hint}>
          {dirty
            ? "有未保存的更改"
            : hasDraft
              ? "本机草稿尚未同步到站点"
              : "当前站点内容"}
        </span>
        <div>
          {(dirty || hasDraft) && (
            <button type="button" className={controls.action} onClick={reset}>
              恢复原文
            </button>
          )}
          <button
            type="button"
            className={controls.secondary}
            disabled={!dirty}
            onClick={saveDraft}
          >
            保存本机草稿
          </button>
          <button
            type="button"
            className={controls.primary}
            disabled={!canSave}
            onClick={save}
          >
            {busy ? "保存中…" : "保存到站点"}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-accent">
          {error}
        </p>
      )}
      {expired && (
        <a
          href="/admin/login"
          className={controls.action}
          target="_blank"
          rel="noreferrer"
        >
          在新标签页登录 ↗
        </a>
      )}
      {note && (
        <p role="status" className="mt-3 text-sm text-ink-secondary">
          {note}
        </p>
      )}
    </fieldset>
  );
}
