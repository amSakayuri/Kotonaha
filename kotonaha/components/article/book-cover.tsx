import { Seal } from "@/components/site/identity";

export function BookCover({ title }: { title: string }) {
  return (
    <div aria-hidden className="book-cover">
      <span>{title}</span>
      <Seal className="absolute bottom-[9%] left-[15%] w-[16%] text-accent" />
    </div>
  );
}
