import { Suspense } from "react";
import type { Metadata } from "next";
import { getHomeInfo } from "@/lib/api/public";
import { Posts } from "../posts";

export const metadata: Metadata = {
  title: "文章编辑",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

export default function EditorPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="m-auto">正在打开编辑器…</p>}>
      <EditorContent params={params} />
    </Suspense>
  );
}

async function EditorContent({ params }: Props) {
  const [{ id }, { blogName }] = await Promise.all([params, getHomeInfo()]);
  return <Posts key={id} blogName={blogName} id={id} />;
}
