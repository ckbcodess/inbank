"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { X } from "@/components/ui/icons"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { hideFocusRingUntilNextMove } from "@/lib/focus-ring"

/**
 * The closing popup, so the Dialog can hold its size while it fades out. A page usually clears what the dialog was
 * showing (the chosen item, a form's fields) in the same update that closes it, so without this the content vanishes
 * first and the box collapses to nothing while it is still on screen.
 */
const DialogPopupContext = React.createContext<React.RefObject<HTMLDivElement | null> | null>(null)

function Dialog({ onOpenChange, open, ...props }: DialogPrimitive.Root.Props) {
  // Whichever way a modal closes (its own buttons, Esc, or the page setting `open` to false), keep the focus ring
  // off the control that gets focus back until the person moves with the keyboard again.
  const wasOpen = React.useRef(false)
  const popupRef = React.useRef<HTMLDivElement | null>(null)
  const frozenSize = React.useRef<{ width: number; height: number } | null>(null)
  // Render runs before the DOM changes, so this is the last moment the popup still has the content it was showing.
  if (open) frozenSize.current = null
  else if (wasOpen.current && popupRef.current) {
    frozenSize.current = { width: popupRef.current.offsetWidth, height: popupRef.current.offsetHeight }
  }

  React.useEffect(() => {
    if (open) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      hideFocusRingUntilNextMove()
    }
  }, [open])

  // Before the browser paints the new (emptier) content, pin the popup to the size it had.
  React.useLayoutEffect(() => {
    const el = popupRef.current
    const size = frozenSize.current
    if (!open && el && size) {
      el.style.height = `${size.height}px`
      el.style.minHeight = `${size.height}px`
    }
  }, [open])

  return (
    <DialogPopupContext.Provider value={popupRef}>
      <DialogPrimitive.Root
        data-slot="dialog"
        open={open}
        onOpenChange={(next, details) => {
          if (!next) hideFocusRingUntilNextMove()
          onOpenChange?.(next, details)
        }}
        {...props}
      />
    </DialogPopupContext.Provider>
  )
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/60 dark:bg-black/75 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md",
        className
      )}
      {...props}
    />
  )
}

export type DialogSize = "sm" | "md" | "lg" | "xl" | "full"

const sizeClasses: Record<DialogSize, string> = {
  sm: "sm:max-w-[456px]",
  md: "sm:max-w-[520px]",
  lg: "sm:max-w-[584px]",
  xl: "sm:max-w-[688px]",
  full: "max-sm:fixed max-sm:inset-0 max-sm:w-full max-sm:h-full max-sm:max-h-none max-sm:rounded-none sm:max-w-none sm:w-full sm:h-full sm:rounded-none",
}

export interface DialogContentProps extends DialogPrimitive.Popup.Props {
  size?: DialogSize
  showCloseButton?: boolean
  showDragHandle?: boolean
  /** Classes for this dialog's own scrim. A dialog opened from inside another can raise it above the outer one. */
  overlayClassName?: string
}

function DialogContent({
  className,
  children,
  size = "md",
  showCloseButton = false,
  showDragHandle = true,
  overlayClassName,
  ...props
}: DialogContentProps) {
  const popupRef = React.useContext(DialogPopupContext)
  return (
    <DialogPortal>
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Popup
        ref={popupRef}
        data-slot="dialog-content"
        data-fullscreen={size === "full" ? "true" : undefined}
        className={cn(
          size === "full"
            ? "surface-raised fixed inset-0 z-50 flex flex-col w-full h-full bg-modal text-foreground overflow-y-auto"
            : "surface-raised fixed top-1/2 left-1/2 z-50 flex flex-col w-full -translate-x-1/2 -translate-y-1/2 rounded-2xl outline-none shadow-[var(--shadow-modal)] bg-modal text-foreground overflow-hidden max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:border-t max-sm:border-border/80 max-sm:max-h-[92dvh]",
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {showDragHandle && size !== "full" && (
          <div className="sm:hidden flex justify-center pt-2 pb-1 select-none shrink-0">
            <div className="w-9 h-1 rounded-full bg-muted-foreground/30" />
          </div>
        )}

        {children}

        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <button
                type="button"
                className={cn(closeButtonClass, "absolute top-4 right-3 sm:top-5 sm:right-4")}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            }
          />
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

/**
 * The close button every dialog shares: a quiet 32px circle that fills on hover, with its hit area grown to 40px
 * (CONSTITUTION §3). Pulled 8px into the padding so the X lines up optically with the content's right edge.
 */
const closeButtonClass =
  "relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-[color,background-color] duration-hover ease-settle after:absolute after:-inset-1 after:content-[''] hover:bg-muted hover:text-foreground"

export interface DialogHeaderProps extends React.ComponentProps<"div"> {
  showCloseButton?: boolean
  onClose?: () => void
}

function DialogHeader({
  className,
  children,
  showCloseButton = true,
  onClose,
  ...props
}: DialogHeaderProps) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        // A hairline under the title (designer, 2026-12-13), so a scrolling body passes under a fixed header.
        "flex min-h-10 items-center justify-between border-b border-border/60 px-5 py-3 sm:px-6 sm:py-4 shrink-0",
        className
      )}
      {...props}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {children}
      </div>

      {showCloseButton && (
        onClose ? (
          <button
            type="button"
            onClick={onClose}
            className={cn(closeButtonClass, "-mr-2 ml-2")}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        ) : (
          <DialogClose
            render={
              <button
                type="button"
                className={cn(closeButtonClass, "-mr-2 ml-2")}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            }
          />
        )
      )}
    </div>
  )
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        "custom-scrollbar scroll-fade max-h-[calc(90vh-130px)] sm:max-h-[75vh] overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 flex flex-col gap-3",
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // No hairline: the body's scroll fade says when more sits above the buttons.
        "flex items-center justify-end gap-2 px-5 pt-2 pb-5 sm:px-6 sm:pb-6 shrink-0 max-sm:gap-3 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-sm:[&>*]:flex-1",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" size="sm" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-h3 font-medium text-foreground tracking-[var(--ls-tight)] truncate", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-body text-muted-foreground leading-normal",
        className
      )}
      {...props}
    />
  )
}

export interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: React.ReactNode
  size?: DialogSize
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
  /** Classes for the scrim, when this modal opens from inside another dialog and must sit above it. */
  overlayClassName?: string
  bodyClassName?: string
  showCloseButton?: boolean
}

export function Modal({
  open,
  onOpenChange,
  title,
  size = "md",
  children,
  footer,
  className,
  overlayClassName,
  bodyClassName,
  showCloseButton = true,
}: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size={size} className={className} overlayClassName={overlayClassName} showCloseButton={false}>
        {title && (
          <DialogHeader showCloseButton={showCloseButton}>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
        )}
        <DialogBody className={bodyClassName}>
          {children}
        </DialogBody>
        {footer && (
          <DialogFooter>
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogBody,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
