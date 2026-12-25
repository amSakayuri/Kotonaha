import type { NumberedPage, SubscriptionFeed } from "@/lib/api/public";
import { AdminError, getJson, request, write } from "../api";

export const categories = { technical: "文章", literary: "作品" };
export const statuses = { pending: "待确认", confirmed: "已确认" };
export type Fields = {
  email: string;
  category: SubscriptionFeed["category"];
  status: keyof typeof statuses;
};
export type Subscription = Fields & { id: string; confirmedAt: string | null };
export type Query = {
  email: string;
  category: Fields["category"] | "";
  status: Fields["status"] | "";
  page: number;
  limit: number;
};
export type Result = NumberedPage<Subscription>;

const endpoint = "subscriptions";

export function readSubscriptions(query: Query, signal: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== "") params.set(key, String(value));
  }
  return request<Result>(endpoint + "?" + params, { signal });
}

export async function saveSubscription(fields: Fields, id?: string) {
  const record = id
    ? await write<Subscription>(
        endpoint + "/" + encodeURIComponent(id),
        "PUT",
        fields,
      )
    : await write<Subscription>(endpoint, "POST", fields);
  if (!record.id) throw new Error("Missing subscription ID");
}

export async function deleteSubscription(id: string) {
  const result = await request<{ success: boolean }>(
    endpoint + "/" + encodeURIComponent(id),
    { method: "DELETE" },
  );
  if (!result.success) throw new Error("Deletion not confirmed");
}

// 仅在管理员明确选择发送确认邮件时走读者申请流程。
export async function invite({ email, category }: Fields) {
  const result = await getJson<{ success: boolean }>("/api/v1/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, category }),
  });
  if (!result.success) throw new Error("Invitation not accepted");
}

const errors: Record<number, string> = {
  400: "请检查邮箱地址、订阅分类和确认状态。",
  401: "登录已过期，请重新登录后重试。",
  403: "当前来源无权更改订阅。",
  409: "这个邮箱已有该分类的订阅，请检查邮箱和分类。",
  429: "申请过于频繁，请稍后重试。",
};

export function errorMessage(
  error: unknown,
  action: "read" | "create" | "edit" | "delete" | "invite",
) {
  if (error instanceof AdminError) {
    if (action === "invite" && error.status === 503)
      return "确认邮件发送失败，请检查邮件设置并刷新名单核对订阅状态。";
    if (errors[error.status]) return errors[error.status];
  }
  return action === "read"
    ? "无法读取订阅名单，请检查网络后重试。"
    : "无法确认操作结果，请刷新名单核对后再试。";
}
