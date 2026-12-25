/* eslint-disable @next/next/no-img-element -- configured HTTPS or same-origin owner image */
import { getAvatar } from "@/lib/api/public";

// A two-character vermilion seal, drawn as paths so it works without a CJK font.
export function Seal({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 40"
      className={className}
      fill="none"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        fill="currentColor"
        d="M2 1.8 37 1q2 0 2 2l-.5 34q0 2-2 2L3 38.6q-2 0-2-2L1.2 4Q1 2 2 1.8Z"
      />
      <g stroke="var(--paper)">
        <path d="M4 4.5 36 4v32l-32-.2Z" />
        <path d="M27 7v3M21 11h12M22 15h10M22 19h10M22 23h10v9H22Z" />
        <path d="M7 9h12M10 7v5m6-5v5M7 16h12M8 13v9h11M12 13v6h5v-6M7 25h12m-6-3v11m-1-7-5 6m7-6 5 6" />
      </g>
    </svg>
  );
}

export async function Portrait({ className }: { className: string }) {
  const url = await getAvatar();
  return url ? <img alt="" className={className} src={url} /> : null;
}
