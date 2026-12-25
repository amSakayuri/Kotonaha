import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ContentLang } from "@/lib/i18n";
import type { Fields, Draft } from "./article-form";

export type Snapshot = {
  at: number;
  language: ContentLang;
  fields?: Fields;
  tagInput?: string;
  zh?: Draft;
  en?: Draft;
};

function valid(value: Snapshot) {
  const f = value?.fields;
  return (
    Number.isFinite(value?.at) &&
    (value.language === "zh" || value.language === "en") &&
    (!f ||
      (["short", "discussion", "novel", "essay"].includes(f.type) &&
        Array.isArray(f.tags) &&
        f.tags.every((t) => typeof t === "string") &&
        [f.date, f.novelId, f.volume, f.chapter].every(
          (v) => typeof v === "string",
        ))) &&
    (value.tagInput === undefined || typeof value.tagInput === "string") &&
    [value.zh, value.en].every(
      (d) =>
        d === undefined ||
        (typeof d?.title === "string" && typeof d.markdown === "string"),
    )
  );
}
function read(key: string) {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return;
    const item = JSON.parse(stored);
    if (valid(item)) return item as Snapshot;
  } catch {
    /* 存储被禁用时仍可继续在线编辑。 */
  }
}

export function useLocalDraft(
  username: string,
  id: string | undefined,
  changes: Omit<Snapshot, "at"> | undefined,
) {
  const key = "kotonaha:writing:v1:" + username + ":" + (id ?? "new");
  const [pending, setPending] = useState(() => read(key));
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState<typeof changes>();
  const previous = useRef(key);
  const owned = useRef(pending?.at);
  const timer = useRef<number | undefined>(undefined);

  function clear() {
    try {
      if (
        owned.current !== undefined &&
        read(previous.current)?.at === owned.current
      )
        localStorage.removeItem(previous.current);
      owned.current = undefined;
      setSaved(undefined);
      setStatus("");
    } catch {
      setStatus("本机草稿清理失败");
    }
  }

  function flush() {
    if (pending || !changes) return;
    try {
      const stored = read(key);
      if (stored && stored.at !== owned.current) {
        setStatus("其他标签页已有草稿，本机自动保存已暂停");
        return;
      }
      const at = Date.now();
      localStorage.setItem(key, JSON.stringify({ ...changes, at }));
      owned.current = at;
      setSaved(changes);
      setStatus(
        "本机已保存 " +
          new Date(at).toLocaleTimeString("zh-CN", { hour12: false }),
      );
    } catch {
      setStatus("本机保存失败，请手动保存到服务器");
    }
  }
  const saveLatest = useEffectEvent(flush);
  const clearLatest = useEffectEvent(clear);
  const migrate = useEffectEvent(() => {
    const oldHistory = previous.current + ":history";
    clear();
    previous.current = key;
    flush();
    try {
      const history = localStorage.getItem(oldHistory);
      if (history && !localStorage.getItem(key + ":history")) {
        localStorage.setItem(key + ":history", history);
        localStorage.removeItem(oldHistory);
      }
    } catch {
      setStatus("本机版本迁移失败，请检查浏览器存储空间");
    }
  });
  useLayoutEffect(() => {
    if (pending) return;
    if (previous.current !== key) {
      migrate();
      return;
    }
    if (!changes) {
      if (owned.current !== undefined) clearLatest();
      return;
    }
    const handle = window.setTimeout(() => {
      timer.current = undefined;
      saveLatest();
    }, 800);
    timer.current = handle;
    return () => window.clearTimeout(handle);
  }, [key, changes, pending]);

  useEffect(() => {
    const persist = () => {
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current);
        timer.current = undefined;
        saveLatest();
      }
    };
    const hide = () => {
      if (document.hidden) persist();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("pagehide", persist);
      document.removeEventListener("visibilitychange", hide);
      persist();
    };
  }, []);

  function history() {
    try {
      const rows = JSON.parse(localStorage.getItem(key + ":history") ?? "[]");
      if (Array.isArray(rows)) return rows.filter(valid) as Snapshot[];
    } catch {
      /* 不影响在线保存 */
    }
    return [];
  }
  function checkpoint(snapshot: Snapshot) {
    const rows = [snapshot, ...history()].slice(0, 5);
    while (rows.length) {
      try {
        localStorage.setItem(key + ":history", JSON.stringify(rows));
        return true;
      } catch {
        rows.pop();
      }
    }
    setStatus("本机空间不足，未保存版本");
    return false;
  }
  function clearHistory() {
    try {
      localStorage.removeItem(key + ":history");
      return true;
    } catch {
      return false;
    }
  }
  return {
    pending,
    status:
      saved !== changes && status.startsWith("本机已保存")
        ? "等待本机保存"
        : status,
    flush,
    history,
    checkpoint,
    clearHistory,
    resolve: (discard: boolean) => {
      if (discard) clear();
      setPending(undefined);
    },
  };
}
