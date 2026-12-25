import { AdminError, request, write } from "../api";
import type { NumberedPage } from "@/lib/api/public";
import type { ContentLang } from "@/lib/i18n";
import type { Fields } from "../subscriptions/api";

export const statuses = {
  pending: "待发送",
  sent: "已发送",
  failed: "发送失败",
};
type Status = keyof typeof statuses;
export type Category = Fields["category"];
export type Delivery = {
  articleId: string;
  subscriberId: string;
  email: string;
  category: Category;
  language: ContentLang;
  title: string | null;
  status: Status;
  attempts: number;
  nextAttemptAt: string | null;
  sentAt: string | null;
  lastError: string | null;
};
export type Result = NumberedPage<Delivery> & {
  counts: Record<Status, number>;
};
export type Query = {
  page: number;
  limit: number;
  email: string;
  category: Category | "";
  status: Status | "";
};
const endpoint = "subscriptions/deliveries";

const reasons = new Map([
  ["SMTP authentication failed.", "SMTP 身份验证失败。"],
  ["SMTP connection timed out.", "连接邮件服务器超时。"],
  ["SMTP connection failed.", "无法连接邮件服务器。"],
  ["SMTP envelope rejected.", "邮件服务器拒绝了发件或收件地址。"],
  ["Email delivery failed.", "邮件投递失败。"],
]);

export function failureReason(reason: string) {
  return reasons.get(reason) ?? reason;
}

export function list(query: Query, signal: AbortSignal) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query))
    if (value !== "") params.set(name, String(value));
  return request<Result>(endpoint + "?" + params, { signal });
}
export async function retry({ articleId, subscriberId }: Delivery) {
  const result = await write<{ success: boolean }>(
    endpoint + "/retry",
    "POST",
    { articleId, subscriberId },
  );
  if (!result.success) throw new Error("Retry not confirmed");
}
export async function test(email?: string) {
  const result = await write<{ success: boolean }>(
    "subscriptions/smtp/" + (email ? "send-test" : "test"),
    "POST",
    email ? { email } : undefined,
  );
  if (!result.success) throw new Error("Test not confirmed");
}
export function redirectExpired(e: unknown) {
  if (e instanceof AdminError && e.status === 401) {
    window.location.replace("/admin/login?next=%2Fadmin%2Fdeliveries");
    return true;
  }
  return false;
}
export function message(e: unknown) {
  if (e instanceof AdminError) {
    switch (e.status) {
      case 400:
        return "请检查邮箱地址和请求参数。";
      case 403:
        return "当前账户或请求来源无权操作。";
      case 404:
        return "未找到对应的投递记录。";
      case 409:
        return "投递状态已变更，请刷新后核对。";
      case 429:
        return "操作过于频繁，请稍后再试。";
      case 502:
        return "邮件服务器连接、认证或发送失败，请核对 SMTP 配置。";
      case 503:
        return "邮件服务尚未就绪，请检查 SMTP 配置。";
    }
  }
  return "请求未完成，请检查网络并核对结果。";
}
export function time(value: string) {
  return new Date(value).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" });
}
