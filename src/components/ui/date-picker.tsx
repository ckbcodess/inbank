"use client"

import * as React from "react"
import { addYears, format, parse, isValid } from "date-fns"
import { Calendar as CalendarIcon } from "@/components/ui/icons"

import { cn } from "@/lib/utils"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"

interface DatePickerProps {
  /** ISO date string (yyyy-MM-dd), matching what a native <input type="date"> stores. */
  value?: string
  /** Called with the new ISO date string (or "" when cleared). */
  onChange?: (value: string) => void
  placeholder?: string
  className?: string
  id?: string
  disabled?: boolean
  /** Earliest day that can be picked, as yyyy-MM-dd. Earlier days are greyed out. */
  min?: string
  /** Latest day that can be picked, as yyyy-MM-dd. Later days are greyed out. */
  max?: string
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  className,
  id,
  disabled,
  min,
  max,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  const parsed = value ? parse(value, "yyyy-MM-dd", new Date()) : undefined
  const selected = parsed && isValid(parsed) ? parsed : undefined
  const minDate = min ? parse(min, "yyyy-MM-dd", new Date()) : undefined
  const maxDate = max ? parse(max, "yyyy-MM-dd", new Date()) : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        className={cn(
          "group flex h-8 w-full items-center justify-between gap-2 field-surface rounded-lg border border-transparent bg-transparent px-2 py-2 text-body whitespace-nowrap transition-[color,background-color,border-color,box-shadow] outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50 dark:bg-border/30 dark:hover:bg-border/50",
          !selected && "text-muted-foreground",
          className
        )}
      >
        {selected ? format(selected, "PP") : placeholder}
        <CalendarIcon className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
      </PopoverTrigger>
      <PopoverContent className="p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
          captionLayout="dropdown"
          startMonth={minDate}
          endMonth={maxDate ?? addYears(new Date(), 2)}
          onSelect={(d) => {
            onChange?.(d ? format(d, "yyyy-MM-dd") : "")
            setOpen(false)
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}
