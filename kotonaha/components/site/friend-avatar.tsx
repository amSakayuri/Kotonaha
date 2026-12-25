"use client";

import { useState } from "react";
import Image from "next/image";

export function FriendAvatar({
  name,
  avatar,
}: {
  name: string;
  avatar: string;
}) {
  const [failed, setFailed] = useState("");
  const frame =
    "size-14 shrink-0 rounded-full border border-rule bg-paper-sunken";
  if (failed === avatar) {
    return (
      <span
        aria-hidden
        className={frame + " grid place-items-center text-xl text-accent"}
      >
        {Array.from(name)[0]}
      </span>
    );
  }
  return (
    <Image
      unoptimized
      src={avatar}
      alt=""
      width={56}
      height={56}
      referrerPolicy="no-referrer"
      className={frame + " object-cover"}
      onError={() => setFailed(avatar)}
    />
  );
}
