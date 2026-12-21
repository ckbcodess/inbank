"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"

import { cn } from "@/lib/utils"
import { Check, Minus } from "@/components/ui/icons"

/** 16px with a 1.5px edge darker than a field's, so an empty box reads at a glance in both themes. */
function Checkbox({ className, indeterminate, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      indeterminate={indeterminate}
      className={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-sm border-[1.5px] border-checkbox-border bg-field transition-colors outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-2.5 after:-inset-y-1.5 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive aria-invalid:aria-checked:border-primary dark:aria-invalid:border-destructive dark:aria-invalid:ring-destructive data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:data-indeterminate:bg-primary",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none"
      >
        {/* Lucide, as every icon (CONSTITUTION §7), at the heaviest stroke the rule allows. */}
        {indeterminate ? (
          <Minus size={12} strokeWidth={1.9} aria-hidden="true" />
        ) : (
          <Check size={12} strokeWidth={1.9} aria-hidden="true" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
