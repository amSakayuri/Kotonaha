import type { Metadata } from "next";
import "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Kotonaha",
    template: "%s · Kotonaha",
  },
  description: "言の葉 — 余白に。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="paper-grain flex min-h-full flex-col">{children}</body>
    </html>
  );
}
