import { clsx } from "clsx";
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// <input type="datetime-local"> reads and writes LOCAL wall-clock time with no
// zone. toISOString() is UTC, so feeding it in shifts the value by the UTC
// offset (5h in Eastern) on every load-and-save.
export function toDateTimeLocal(date) {
  const d = new Date(date)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
