import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { History, ReadingPreview, Recovery } from "./editor-dialogs";
import { CloudHistory } from "./cloud-history";
import { Schedule } from "./schedule";
import { useLocalDraft, type Snapshot } from "./local-draft";
import type { ContentLang } from "@/lib/i18n";
import { articleHref, type ArticleKind } from "@/lib/routes";
import { AdminShell } from "../admin-shell";
import {
  AdminError,
  beijingTime,
  request,
  errorMessage,
  kinds,
  languages,
  write,
  type Article,
  type Novel,
  type Translation,
} from "./api";
import {
  draftFor,
  fieldsFor,
  metadata,
  validate,
  withTranslation,
  type Draft,
  type Fields,
} from "./article-form";
import { NovelDialog } from "./novel-dialog";
import { ArticleActionDialog } from "./article-action-dialog";
import { WritingArea } from "../writing-area";
import { ReadingStats } from "./reading-stats";
import styles from "../admin.module.css";

type Props = {
  blogName: string;
  username: string;
  initial?: Article;
  novels: Novel[];
};

export default function Editor({ blogName, username, initial, novels }: Props) {
  const [article, setArticle] = useState(initial);
  const [loaded, setLoaded] = useState(initial);
  const [books, setBooks] = useState(novels);
  const [dialog, setDialog] = useState<"new" | "edit">();
  const [withdrawing, setWithdrawing] = useState(false);
  useLayoutEffect(() => () => setWithdrawing(false), []);
  const [language, setLanguage] = useState<ContentLang>(
    initial?.translations.length === 1
      ? initial.translations[0].language
      : "zh",
  );
  const [drafts, setDrafts] = useState(() => ({
    zh: draftFor(initial, "zh"),
    en: draftFor(initial, "en"),
  }));
  const [fields, setFields] = useState(() => fieldsFor(initial));
  const [savedFields, setSavedFields] = useState(fields);
  const [tagInput, setTagInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState("");
  const confirm = useRef<HTMLDialogElement>(null);
  const tagsId = useId();
  const confirmTitleId = useId();
  const [confirmPublish, setConfirmPublish] = useState(false);
  const draft = drafts[language];
  const version = article?.translations.find((t) => t.language === language);
  const book = books.find((item) => item.id === fields.novelId);
  const sharedChanged =
    JSON.stringify(fields) !== JSON.stringify(savedFields) || !!tagInput.trim();
  const updatesPublic = !!article?.firstPublishedAt && sharedChanged;
  const published = !!version?.publishedAt;

  function changed(lang: ContentLang) {
    const original = draftFor(article, lang);
    return (
      original.title !== drafts[lang].title ||
      original.markdown !== drafts[lang].markdown
    );
  }
  const unsaved = sharedChanged || changed("zh") || changed("en");
  const [focusMode, setFocusMode] = useState(false);
  const [reading, setReading] = useState(false);
  const [versions, setVersions] = useState<Snapshot[]>();
  const [panel, setPanel] = useState<"cloud" | "schedule">();
  const zh = changed("zh") ? drafts.zh : undefined;
  const en = changed("en") ? drafts.en : undefined;
  const changes = useMemo(
    () =>
      unsaved
        ? {
            language,
            zh,
            en,
            fields: !article || sharedChanged ? fields : undefined,
            tagInput,
          }
        : undefined,
    [language, zh, en, sharedChanged, fields, tagInput, unsaved, article],
  );
  const local = useLocalDraft(username, article?.id, changes);
  const applyPublication = useEffectEvent((fresh: Article) => {
    setArticle(fresh);
    setDrafts({
      zh: changed("zh") ? drafts.zh : draftFor(fresh, "zh"),
      en: changed("en") ? drafts.en : draftFor(fresh, "en"),
    });
    const next = fieldsFor(fresh);
    setSavedFields(next);
    if (!sharedChanged) setFields(next);
    setNotice("已刷新定时发布状态。");
  });
  useEffect(() => {
    if (!article || busy || panel) return;
    const id = article.id;
    const due = Math.min(
      ...article.translations.flatMap((t) =>
        t.scheduledAt ? [Date.parse(t.scheduledAt)] : [],
      ),
    );
    if (!Number.isFinite(due)) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    function check() {
      if (signal.aborted) return;
      if (Date.now() < due) {
        timer = window.setTimeout(
          check,
          Math.min(due - Date.now() + 1000, 2147483647),
        );
        return;
      }
      request<Article>("articles/" + id, { signal })
        .then((fresh) => {
          if (signal.aborted) return;
          if (
            fresh.translations.some(
              (t) => t.scheduledAt && Date.parse(t.scheduledAt) <= Date.now(),
            )
          ) {
            timer = window.setTimeout(check, 10000);
            return;
          }
          applyPublication(fresh);
        })
        .catch(() => {
          if (!signal.aborted) timer = window.setTimeout(check, 30000);
        });
    }
    check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [article, busy, panel]);
  function snapshot(): Snapshot {
    return { at: Date.now(), language, fields, tagInput, ...drafts };
  }
  function restore(item: Snapshot) {
    if (item.fields) {
      setFields(article ? { ...item.fields, type: article.type } : item.fields);
      setTagInput(item.tagInput ?? "");
    }
    setDrafts({ zh: item.zh ?? drafts.zh, en: item.en ?? drafts.en });
    setLanguage(item.language);
    setError("");
    setNotice("已恢复到编辑区，尚未提交。");
  }
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.isComposing || document.querySelector("dialog[open]")) return;
    if (event.key === "Escape" && focusMode) setFocusMode(false);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (!busy && (!version || sharedChanged || changed(language)))
        prepare(false);
    }
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  // 浏览器后退会恢复编辑器。采用服务器最新的发布状态，保留本地尚未保存的输入。
  if (initial && initial !== loaded) {
    setLoaded(initial);
    setArticle(initial);
    setDrafts({
      zh: changed("zh") ? drafts.zh : draftFor(initial, "zh"),
      en: changed("en") ? drafts.en : draftFor(initial, "en"),
    });
    const freshFields = fieldsFor(initial);
    setSavedFields(freshFields);
    if (!sharedChanged) setFields(freshFields);
    setNotice("");
  }
  useEffect(() => {
    if (!unsaved && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved, busy]);

  function canLeave() {
    return (
      !busy && (!unsaved || window.confirm("还有未保存的更改，确定离开吗？"))
    );
  }
  function clearMessages() {
    setNotice("");
    setError("");
  }
  function updateFields(patch: Partial<Fields>) {
    clearMessages();
    setFields({ ...fields, ...patch });
  }
  function updateDraft(patch: Partial<Draft>) {
    clearMessages();
    setDrafts({ ...drafts, [language]: { ...draft, ...patch } });
  }
  function tagsWithInput() {
    const added = tagInput
      .split(/[,，、\n]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    return [...new Set([...fields.tags, ...added])];
  }
  function commitTags() {
    if (tagInput.trim()) updateFields({ tags: tagsWithInput() });
    setTagInput("");
  }
  function prepare(publish: boolean) {
    if (busy) return;
    clearMessages();
    const issue = validate({ ...fields, tags: tagsWithInput() }, draft);
    if (issue) {
      setError(issue);
      return;
    }
    if (
      publish ||
      published ||
      updatesPublic ||
      (version?.scheduledAt && Date.parse(version.scheduledAt) <= Date.now())
    ) {
      setConfirmPublish(publish);
      confirm.current?.showModal();
    } else void save(false);
  }

  async function save(publish: boolean) {
    if (busy) return;
    local.flush();
    if (article && (sharedChanged || changed(language))) {
      local.checkpoint({
        at: Date.now(),
        language,
        fields: savedFields,
        zh: draftFor(article, "zh"),
        en: draftFor(article, "en"),
      });
    }
    setBusy(true);
    setExpired(false);
    const form = { ...fields, tags: tagsWithInput() };
    let saved = article;
    let stage = "保存文章信息";
    try {
      if (!saved || sharedChanged) {
        const data = metadata(form, saved);
        saved = saved
          ? await write<Article>("articles/" + saved.id, "PUT", data)
          : await write<Article>("articles", "POST", {
              type: form.type,
              ...data,
            });
        // 保留已创建的 ID。即使后续正文保存失败，重试仍然更新同一篇文章。
        setArticle(saved);
        setSavedFields(form);
        setFields(form);
        setTagInput("");
        if (!article)
          window.history.replaceState(null, "", "/admin/posts/" + saved.id);
      }
      const path = "articles/" + saved.id + "/translations/" + language;
      if (!version || changed(language)) {
        stage = "保存" + languages[language] + "正文";
        const result = await write<Translation>(path, "PUT", {
          title: draft.title.trim() || null,
          markdown: draft.markdown,
        });
        saved = withTranslation(saved, result);
        setArticle(saved);
        setDrafts({ ...drafts, [language]: draftFor(saved, language) });
      }
      if (publish) {
        stage = "发布" + languages[language] + "版";
        const result = await write<Translation>(path + "/publish", "POST");
        setArticle(withTranslation(saved, result));
      }
      setNotice(
        languages[language] +
          (publish ? "版已发布" : published ? "版已更新" : "草稿已保存"),
      );
    } catch (error) {
      setExpired(error instanceof AdminError && error.status === 401);
      setError(stage + "失败。" + errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const action = published ? "保存更改" : "保存草稿";
  return (
    <AdminShell
      blogName={blogName}
      username={username}
      section="posts"
      focusMode={focusMode}
      canLeave={canLeave}
    >
      {!focusMode && (
        <header className={styles.header}>
          <h1>{article ? "编辑文章" : "新建文章"}</h1>
          <Link
            href="/admin/posts"
            className={styles.action}
            onNavigate={(event) => {
              if (!canLeave()) event.preventDefault();
            }}
          >
            ← 返回文章列表
          </Link>
        </header>
      )}
      <div className={styles.toolbar + (focusMode ? "" : " mt-5")}>
        <div className="flex flex-wrap gap-x-4">
          <button
            type="button"
            className={styles.action}
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? "退出全屏" : "全屏写作"}
          </button>
          <button
            type="button"
            className={styles.action}
            onClick={() => setReading(true)}
          >
            阅读预览
          </button>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={() => setVersions(local.history())}
          >
            本机版本
          </button>
          {article && (
            <button
              type="button"
              className={styles.action}
              disabled={busy}
              onClick={() => setPanel("cloud")}
            >
              云端版本
            </button>
          )}
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={() => {
              if (local.checkpoint(snapshot())) {
                clearMessages();
                setNotice("已保留本机版本。");
              }
            }}
          >
            保留本机版本
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4">
          <ReadingStats language={language} markdown={draft.markdown} />
          <span className="text-xs text-ink-secondary">
            {local.status || (unsaved ? "等待本机保存" : "本机自动保存已开启")}
          </span>
        </div>
      </div>
      <fieldset
        disabled={busy}
        className={focusMode ? styles.focusEditor : "mt-4 min-w-0"}
      >
        <div hidden={focusMode}>
          <div className={styles.properties}>
            <label className={styles.field}>
              文章类型
              <select
                className={styles.input}
                disabled={!!article}
                value={fields.type}
                onChange={(e) =>
                  updateFields({ type: e.target.value as ArticleKind })
                }
              >
                {Object.entries(kinds).map(([type, label]) => (
                  <option key={type} value={type}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              文章日期（北京时间）
              <input
                type="datetime-local"
                className={styles.input}
                value={fields.date}
                onChange={(e) => updateFields({ date: e.target.value })}
              />
            </label>
            <div className={styles.field}>
              <label htmlFor={tagsId}>标签</label>
              <div className="flex flex-wrap items-center gap-x-3 border-b border-rule focus-within:border-accent">
                {fields.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="min-h-10 max-w-full cursor-pointer text-sm wrap-anywhere text-ink hover:text-accent"
                    aria-label={"移除标签 " + tag}
                    onClick={() =>
                      updateFields({
                        tags: fields.tags.filter((value) => value !== tag),
                      })
                    }
                  >
                    #{tag} ×
                  </button>
                ))}
                <input
                  id={tagsId}
                  value={tagInput}
                  className="min-h-10 w-32 min-w-0 flex-1 text-sm text-ink placeholder:text-ink-tertiary focus-visible:outline-none"
                  placeholder="回车添加，逗号分隔"
                  onChange={(e) => {
                    clearMessages();
                    setTagInput(e.target.value);
                  }}
                  onBlur={commitTags}
                  onKeyDown={(e) => {
                    if (!e.nativeEvent.isComposing && e.key === "Enter") {
                      e.preventDefault();
                      commitTags();
                    }
                  }}
                />
              </div>
            </div>
          </div>
          {fields.type === "novel" && (
            <div className={styles.chapter}>
              <label className={styles.field}>
                所属小说
                <select
                  className={styles.input}
                  value={fields.novelId}
                  onChange={(e) => updateFields({ novelId: e.target.value })}
                >
                  <option value="">请选择小说</option>
                  {books.map((book) => (
                    <option key={book.id} value={book.id}>
                      {book.titleZh}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-4">
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => setDialog("new")}
                >
                  新建小说
                </button>
                {book && (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => setDialog("edit")}
                  >
                    编辑书目
                  </button>
                )}
              </div>
              {(["volume", "chapter"] as const).map((key) => (
                <label key={key} className={styles.field}>
                  {key === "volume" ? "卷号" : "章号"}
                  <input
                    className={styles.input}
                    type="number"
                    min={1}
                    max={1000000}
                    value={fields[key]}
                    onChange={(e) => updateFields({ [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
        <div className={styles.toolbar + (focusMode ? "" : " mt-7")}>
          <div role="group" aria-label="语言版本" className="flex gap-5">
            {(["zh", "en"] as const).map((lang) => {
              const item = article?.translations.find(
                (t) => t.language === lang,
              );
              return (
                <button
                  key={lang}
                  type="button"
                  className={styles.tab}
                  aria-pressed={lang === language}
                  onClick={() => {
                    setLanguage(lang);
                    clearMessages();
                  }}
                >
                  {languages[lang]}
                  <span className="ml-2 text-xs">
                    {item?.publishedAt
                      ? "已发布"
                      : item?.scheduledAt
                        ? "定时"
                        : item
                          ? "草稿"
                          : changed(lang)
                            ? "未保存"
                            : "未创建"}
                    {item && changed(lang) ? " *" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {article && version && !published && (
            <div className="flex flex-wrap items-center gap-x-4 text-sm">
              {version.scheduledAt && (
                <time className="text-accent" dateTime={version.scheduledAt}>
                  {beijingTime(version.scheduledAt)}（北京时间）
                </time>
              )}
              <button
                className={styles.action}
                type="button"
                onClick={() => setPanel("schedule")}
              >
                {version.scheduledAt ? "管理定时" : "定时发布"}
              </button>
            </div>
          )}
          {!focusMode && published && article && (
            <div className="flex items-center gap-5">
              <a
                className={styles.action}
                href={articleHref(article, language)}
                target="_blank"
                rel="noreferrer"
              >
                查看原文 ↗
              </a>
              <button
                type="button"
                className={styles.action}
                aria-haspopup="dialog"
                onClick={() => setWithdrawing(true)}
              >
                撤回{languages[language]}版
              </button>
            </div>
          )}
        </div>
        <input
          aria-label="文章标题"
          value={draft.title}
          onChange={(e) => updateDraft({ title: e.target.value })}
          className="w-full border-b border-rule py-3 text-2xl font-semibold placeholder:text-ink-tertiary focus:border-accent focus-visible:outline-none"
          placeholder={
            fields.type === "short" ? "即时标题（选填）" : "文章标题"
          }
        />
        <WritingArea
          key={language}
          kind={fields.type}
          language={language}
          markdown={draft.markdown}
          onChange={(markdown) => updateDraft({ markdown })}
        />
      </fieldset>
      <footer className={styles.saveBar}>
        <div className="min-w-0 text-sm text-ink-secondary">
          {error ? (
            <p role="alert" className="text-accent">
              {error}
            </p>
          ) : (
            <p role="status">
              {busy
                ? "正在保存…"
                : notice ||
                  (published
                    ? "保存后将直接更新已发布内容。"
                    : "保存当前语言版本及共用的文章信息。")}
            </p>
          )}
          {expired && (
            <a
              className={styles.action}
              href="/admin/login"
              target="_blank"
              rel="noreferrer"
            >
              在新标签页登录 ↗
            </a>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={published ? styles.primary : styles.secondary}
            title="Ctrl / ⌘ + S"
            disabled={
              busy || (!!version && !sharedChanged && !changed(language))
            }
            onClick={() => prepare(false)}
          >
            {action}
          </button>
          {!published && (
            <button
              type="button"
              className={styles.primary}
              disabled={busy}
              onClick={() => prepare(true)}
            >
              {version?.scheduledAt
                ? "立即发布"
                : "发布" + languages[language] + "版"}
            </button>
          )}
        </div>
      </footer>
      {article && panel === "cloud" && (
        <CloudHistory
          article={article}
          dirty={unsaved}
          close={() => setPanel(undefined)}
          restore={(saved) => {
            const next = fieldsFor(saved);
            setArticle(saved);
            setFields(next);
            setSavedFields(next);
            setTagInput("");
            setDrafts({ zh: draftFor(saved, "zh"), en: draftFor(saved, "en") });
            if (saved.translations.length === 1)
              setLanguage(saved.translations[0].language);
            setPanel(undefined);
            setError("");
            setNotice("已恢复云端版本，所有语言均为草稿。");
          }}
        />
      )}
      {article && version && panel === "schedule" && (
        <Schedule
          id={article.id}
          version={version}
          dirty={sharedChanged || changed(language)}
          close={() => setPanel(undefined)}
          done={(result) => {
            setArticle(withTranslation(article, result));
            setPanel(undefined);
            setError("");
            setNotice(
              languages[language] +
                (result.scheduledAt
                  ? "版已设置定时发布。"
                  : "版已取消定时发布。"),
            );
          }}
        />
      )}
      {local.pending && (
        <Recovery
          item={local.pending}
          restore={() => {
            restore(local.pending!);
            local.resolve(false);
          }}
          discard={() => local.resolve(true)}
        />
      )}
      {versions && (
        <History
          items={versions}
          close={() => setVersions(undefined)}
          clear={() => {
            if (local.clearHistory()) setVersions([]);
          }}
          restore={(item) => {
            if (!local.checkpoint(snapshot())) return;
            restore(item);
            setVersions(undefined);
          }}
        />
      )}
      {reading && (
        <ReadingPreview
          draft={draft}
          fields={{ ...fields, tags: tagsWithInput() }}
          date={article?.firstPublishedAt ?? undefined}
          language={language}
          close={() => setReading(false)}
        />
      )}
      {withdrawing && article && (
        <ArticleActionDialog
          entry={article}
          action="unpublish"
          language={language}
          unsaved={unsaved}
          onClose={() => setWithdrawing(false)}
          onUnpublished={(updated, message) => {
            setArticle(updated);
            setError("");
            setExpired(false);
            setNotice(message);
          }}
        />
      )}
      {dialog && (
        <NovelDialog
          book={dialog === "edit" ? book : undefined}
          onClose={() => setDialog(undefined)}
          onSaved={(item) => {
            setBooks([...books.filter((b) => b.id !== item.id), item]);
            updateFields({ novelId: item.id });
            setDialog(undefined);
          }}
        />
      )}
      <dialog
        className={styles.dialog}
        ref={confirm}
        aria-labelledby={confirmTitleId}
      >
        <h2 id={confirmTitleId}>
          {confirmPublish
            ? "发布" + languages[language] + "版"
            : published
              ? "更新已发布的文章"
              : "更新共用信息"}
        </h2>
        <div className="my-5 grid gap-2 text-ink-secondary">
          {confirmPublish && (
            <p>
              {article?.firstPublishedAt
                ? "这个语言版本将对读者可见。"
                : "发布后读者即可阅读。首次发布会通知该分类的订阅者，重新发布不会重复发送邮件。"}
            </p>
          )}
          {published && <p>更改会直接对读者可见。</p>}
          {version?.scheduledAt && (
            <p>
              {confirmPublish
                ? "立即发布将取消原定时任务。"
                : "已到定时发布时间，保存可能直接更新公开内容。"}
            </p>
          )}
          {updatesPublic && <p>共用信息的更改会同步到已发布版本。</p>}
          {!published && !confirmPublish && (
            <p>{languages[language]}版正文将保留为草稿。</p>
          )}
        </div>
        <div className="flex justify-end gap-5">
          <button
            type="button"
            className={styles.action}
            onClick={() => confirm.current?.close()}
          >
            取消
          </button>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              confirm.current?.close();
              void save(confirmPublish);
            }}
          >
            {confirmPublish ? "确认发布" : "确认保存"}
          </button>
        </div>
      </dialog>
    </AdminShell>
  );
}
