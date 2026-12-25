import type { Metadata } from "next";
import "./fonts";
import "./globals.css";
import { getHomeInfo } from "@/lib/api/public";
import { PREFERENCE_SCRIPT } from "@/lib/preference-keys";

export async function generateMetadata(): Promise<Metadata> {
  const { blogName } = await getHomeInfo();
  return {
    title: { default: blogName, template: `%s · ${blogName}` },
    description: "言の葉 — 余白に。",
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // lang / data-theme are adjusted by PREFERENCE_SCRIPT before hydration.
    <html lang="zh-CN" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCE_SCRIPT }} />
      </head>
      <body className="paper-grain flex min-h-full flex-col">{children}</body>
    </html>
  );
}
