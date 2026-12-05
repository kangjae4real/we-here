"use client";

import { ko } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { PopoverContent } from "@/components/ui/popover";
import { MIN_MET_ON } from "./date";

/** Popover body for the first-met date: the shadcn Calendar from MIN_MET_ON to `max` ("YYYY-MM-DD"). */
export function MetOnCalendar({
  value,
  max,
  onPick,
}: {
  /** "YYYY-MM-DD", or "" for none yet. */
  value: string;
  max: string;
  onPick: (iso: string) => void;
}) {
  const selected = value ? new Date(`${value}T00:00`) : undefined;
  const first = new Date(`${MIN_MET_ON}T00:00`);
  const last = new Date(`${max}T00:00`);
  return (
    <PopoverContent
      aria-label="처음 만난 날 고르기"
      align="end"
      sideOffset={10}
      className="w-auto rounded-[20px] p-3 shadow-soft ring-line"
    >
      <Calendar
        mode="single"
        required
        autoFocus
        locale={ko}
        captionLayout="dropdown"
        startMonth={first}
        endMonth={last}
        disabled={[{ before: first }, { after: last }]}
        selected={selected}
        defaultMonth={selected ?? last}
        onSelect={(day) => onPick(day.toLocaleDateString("sv-SE"))}
        className="p-0 [--cell-size:--spacing(10)]"
      />
    </PopoverContent>
  );
}
