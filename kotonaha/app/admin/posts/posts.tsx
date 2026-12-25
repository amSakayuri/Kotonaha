"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { AdminShell } from "../admin-shell";
import {
  AdminError,
  errorMessage,
  request,
  readAll,
  type Article,
  type Entry,
  type Novel,
} from "./api";
import { ArticleList } from "./article-list";

const Editor = dynamic(() => import("./editor"), {
  loading: () => <p role="status">正在打开编辑器…</p>,
});

type Workspace = {
  username: string;
  novels: Novel[];
  article?: Article;
  entries: Entry[];
};

async function loadWorkspace(
  id: string | undefined,
  signal: AbortSignal,
): Promise<Workspace> {
  const { admin } = await request<{ admin: { username: string } }>("auth/me", {
    signal,
  });
  if (id && id !== "new" && !/^[a-f0-9-]{36}$/i.test(id))
    throw new AdminError(404);
  const [novels, entries, article] = await Promise.all([
    readAll<Novel>("novels", signal),
    id ? [] : readAll<Entry>("articles", signal),
    id && id !== "new"
      ? request<Article>("articles/" + id, { signal })
      : undefined,
  ]);
  return { username: admin.username, novels, entries, article };
}

type PostsProps = { blogName: string; id?: string };

export function Posts(props: PostsProps) {
  // 新打开编辑页时隔离表单状态，浏览器前进、后退时保留原稿。
  const { bfcacheId } = useRouter();
  return <PostsContent key={props.id ? bfcacheId : "list"} {...props} />;
}

function PostsContent({ blogName, id }: PostsProps) {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    // 首次保存后地址已替换为文章 ID，后退恢复时按当前地址重新读取。
    const currentId =
      id === "new" ? window.location.pathname.split("/").pop() : id;
    loadWorkspace(currentId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setWorkspace(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error instanceof AdminError && error.status === 401) {
          window.location.replace(
            "/admin/login?next=" + encodeURIComponent(window.location.pathname),
          );
          return;
        }
        setError(errorMessage(error));
      });
    return () => controller.abort();
  }, [id, revision]);

  if (error || !workspace)
    return (
      <main className="relative m-auto p-6 text-center text-ink-secondary">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <div className="mt-4 flex justify-center gap-6">
              {id && (
                <Link className="py-2" href="/admin/posts">
                  文章列表
                </Link>
              )}
              <button
                className="cursor-pointer py-2 text-accent"
                onClick={() => {
                  setError("");
                  setRevision((v) => v + 1);
                }}
              >
                重试
              </button>
            </div>
          </>
        ) : (
          <p role="status">正在读取文章…</p>
        )}
      </main>
    );

  const { username, novels, article, entries } = workspace;
  if (id)
    return (
      <Editor
        key={username}
        blogName={blogName}
        username={username}
        initial={article}
        novels={novels}
      />
    );
  return (
    <AdminShell blogName={blogName} username={username} section="posts">
      <ArticleList
        refresh={() => setRevision((v) => v + 1)}
        entries={entries}
        novels={novels}
        onChange={(id, updated) => {
          setWorkspace(
            (current) =>
              current && {
                ...current,
                entries: updated
                  ? current.entries.map((entry) =>
                      entry.id === id ? updated : entry,
                    )
                  : current.entries.filter((entry) => entry.id !== id),
              },
          );
        }}
      />
    </AdminShell>
  );
}
