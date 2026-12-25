import type { FriendLink, NumberedPage } from "@/lib/api/public";
import { getJson } from "../api";

export async function readFriends(signal: AbortSignal) {
  const items: FriendLink[] = [];
  for (let page = 1; ; page++) {
    const data = await getJson<NumberedPage<FriendLink>>(
      `/api/v1/friends?page=${page}&limit=100`,
      { signal },
    );
    items.push(...data.items);
    if (page * data.limit >= data.total) return items;
  }
}
