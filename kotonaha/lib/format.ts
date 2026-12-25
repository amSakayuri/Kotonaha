/** Dates are shown in the site's editorial timezone for stable server output. */
const TIME_ZONE = "Asia/Shanghai";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
 timeZone: TIME_ZONE,year:"numeric",month:"2-digit",day:"2-digit",
});

export function dateParts(iso:string){
 const parts=dateFormatter.formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    monthDay: `${get("month")}.${get("day")}`,
  };
}

export function formatDate(iso: string) {
  const d = dateParts(iso);
  return `${d.year}.${d.month}.${d.day}`;
}

/** Group digits of a (possibly huge) decimal string: "1234567" → "1,234,567". */
export function groupDigits(value: string | number) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
