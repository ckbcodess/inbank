"use client"

import * as React from "react"

import { LIST_CARD_CLASS } from "@/components/ui/list-card"
import { cn } from "@/lib/utils"

/**
 * The box every table sits in (designer: the FX rates table is the look for all of them). The list card's edge around
 * a white body. Use it for any new table, with the parts below; never style a table by hand.
 */
function TableCard({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="table-card" className={cn(LIST_CARD_CLASS, "gap-0 p-0 [--card:var(--table)]", className)} {...props} />
}

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        // Default to natural (auto) column sizing. Tables that need stable
        // columns across search/filter/pagination opt into `table-fixed` and
        // set explicit column widths themselves (e.g. customers, stock, suppliers).
        className={cn("w-full caption-bottom text-body", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr:hover]:bg-transparent", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
        // A row that does something is pressed like a button: it settles one step darker while the pointer is down.
        props.onClick && "cursor-pointer active:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "bg-[var(--table-head)] px-4 py-3 text-left align-middle text-body font-normal whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-4 py-3 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-3 text-body text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  TableCard,
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
