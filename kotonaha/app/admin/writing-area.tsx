import {
  lazy,
  memo,
  Suspense,
  useDeferredValue,
  useId,
  useRef,
  useState,
} from "react";
import { Markdown } from "@/components/markdown";
import type { ArticleKind } from "@/lib/routes";
import type { ContentLang } from "@/lib/i18n";
import styles from "./admin.module.css";

const modes = ["编辑", "分栏", "预览"] as const;
const formats = [
  ["加粗", "**", "**", "b"],
  ["斜体", "*", "*", "i"],
  ["链接", "[", "](https://)", "k"],
  ["行内代码", "`", "`", ""],
] as const;
const Preview = memo(Markdown);
const Picker = lazy(() =>
  import("./assets/picker").then(({ Picker }) => ({ default: Picker })),
);
export const prose: Record<ArticleKind, string> = {
  short: "prose-short",
  discussion: "prose-technical",
  novel: "prose-novel",
  essay: "",
};

export function WritingArea({
  kind,
  label = "Markdown 正文",
  language,
  markdown,
  onChange,
}: {
  kind?: ArticleKind;
  label?: string;
  language?: ContentLang;
  markdown: string;
  onChange: (value: string) => void;
}) {
  const [mode, setMode] = useState<(typeof modes)[number]>(() =>
    window.matchMedia("(min-width: 900px)").matches ? "分栏" : "编辑",
  );
  const preview = useDeferredValue(markdown);
  const bodyId = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [selection, setSelection] = useState<{ start: number; end: number }>();
  function format([label, left, right]: (typeof formats)[number]) {
    const area = editor.current;
    if (!area) return;
    const { selectionStart: start, selectionEnd: end } = area;
    const selected = markdown.slice(start, end);
    const text = selected || label;
    const unwrap =
      label !== "链接" &&
      start >= left.length &&
      markdown.slice(start - left.length, start) === left &&
      markdown.startsWith(right, end);
    const pos = unwrap ? start - left.length : start + left.length;
    onChange(
      unwrap
        ? markdown.slice(0, pos) + selected + markdown.slice(end + right.length)
        : markdown.slice(0, start) + left + text + right + markdown.slice(end),
    );
    requestAnimationFrame(() => {
      area.focus();
      if (label === "链接" && selected) {
        const url = pos + text.length + 2;
        area.setSelectionRange(url, url + "https://".length);
      } else
        area.setSelectionRange(pos, pos + (unwrap ? selected : text).length);
    });
  }
  return (
    <div className="mt-4">
      <div className={styles.toolbar}>
        <div className="flex flex-wrap items-center gap-x-3">
          <label htmlFor={bodyId} className="text-sm text-ink-secondary">
            {label}
          </label>
          {kind &&
            mode !== "预览" &&
            formats.map((item) => (
              <button
                key={item[0]}
                type="button"
                className={styles.action}
                title={
                  item[3]
                    ? item[0] + " (Ctrl / ⌘ + " + item[3].toUpperCase() + ")"
                    : item[0]
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => format(item)}
              >
                {item[0]}
              </button>
            ))}
        </div>
        <div
          role="group"
          aria-label="编辑视图"
          className="flex flex-wrap gap-4"
        >
          {mode !== "预览" && (
            <button
              type="button"
              className={styles.action}
              aria-haspopup="dialog"
              onClick={() => {
                const area = editor.current;
                if (area)
                  setSelection({
                    start: area.selectionStart,
                    end: area.selectionEnd,
                  });
              }}
            >
              插入图片
            </button>
          )}
          {modes.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.tab}
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.writing} data-split={mode === "分栏"}>
        {mode !== "预览" && (
          <textarea
            ref={editor}
            id={bodyId}
            aria-label={label}
            spellCheck={false}
            value={markdown}
            onKeyDown={(e) => {
              if (
                !kind ||
                e.nativeEvent.isComposing ||
                !(e.ctrlKey || e.metaKey) ||
                e.altKey ||
                e.shiftKey
              )
                return;
              const item = formats.find(
                (f) => f[3] && f[3] === e.key.toLowerCase(),
              );
              if (item) {
                e.preventDefault();
                format(item);
              }
            }}
            onChange={(e) => onChange(e.target.value)}
            placeholder="从这里开始写作…"
          />
        )}
        {mode !== "编辑" && (
          <div
            role="region"
            aria-label="正文预览"
            className={styles.preview}
            onClickCapture={(e) => {
              if ((e.target as HTMLElement).closest("a")) e.preventDefault();
            }}
          >
            {preview.trim() ? (
              <Preview
                className={kind ? "prose " + prose[kind] : "prose"}
                source={preview}
                lang={language === "zh" ? "zh-CN" : "en"}
              />
            ) : (
              <span className="text-sm text-ink-tertiary">正文预览</span>
            )}
          </div>
        )}
      </div>
      {selection && (
        <Suspense fallback={<p role="status">正在打开资源库…</p>}>
          <Picker
            onClose={() => setSelection(undefined)}
            onPick={(value) => {
              onChange(
                markdown.slice(0, selection.start) +
                  value +
                  markdown.slice(selection.end),
              );
              setSelection(undefined);
              const next = selection.start + value.length;
              requestAnimationFrame(() => {
                editor.current?.focus();
                editor.current?.setSelectionRange(next, next);
              });
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
