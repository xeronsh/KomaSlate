import * as React from "react";
import { Dialog as RTDialog } from "@radix-ui/themes";
import { X } from "@phosphor-icons/react";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

export const Dialog = RTDialog.Root;
export const DialogTrigger = RTDialog.Trigger;
export const DialogClose = RTDialog.Close;

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof RTDialog.Content> {
  /** Show top-right close button (defaults to true). */
  showCloseButton?: boolean;
}

/** Centered modal dialog container backed by official @radix-ui/themes Dialog.Content. */
export const DialogContent = React.forwardRef<HTMLDivElement, DialogContentProps>(
  ({ className, children, showCloseButton = true, maxWidth = "560px", style, ...props }, ref) => (
    <RTDialog.Content
      ref={ref}
      maxWidth={maxWidth}
      style={{ padding: 0, ...style }}
      className={cn(
        "relative z-modal flex max-h-[88vh] flex-col overflow-hidden rounded-xl border border-hairline bg-surface shadow-modal",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <RTDialog.Close>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="关闭"
            className="absolute right-3.5 top-3.5 text-muted hover:text-ink"
          >
            <X className="size-4" />
          </Button>
        </RTDialog.Close>
      )}
    </RTDialog.Content>
  ),
);
DialogContent.displayName = "DialogContent";

/** Dialog header bar with bottom hairline divider. */
export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col gap-1 border-b border-[var(--gray-a4)] px-5 py-4 pr-12",
        className,
      )}
      {...props}
    />
  );
}

/** Accessible dialog heading backed by @radix-ui/themes Dialog.Title. */
export const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.ComponentPropsWithoutRef<typeof RTDialog.Title>
>(({ className, size = "4", ...props }, ref) => (
  <RTDialog.Title
    ref={ref}
    size={size}
    className={cn("font-semibold text-ink", className)}
    {...props}
  />
));
DialogTitle.displayName = "DialogTitle";

/** Accessible dialog subtitle backed by @radix-ui/themes Dialog.Description. */
export const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.ComponentPropsWithoutRef<typeof RTDialog.Description>
>(({ className, size = "2", color = "gray", ...props }, ref) => (
  <RTDialog.Description
    ref={ref}
    size={size}
    color={color}
    className={cn("text-muted", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";

/** Scrollable dialog body container. */
export function DialogBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex-1 overflow-y-auto px-5 py-4", className)} {...props} />;
}

/** Dialog footer action bar with top hairline divider. */
export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-2 border-t border-[var(--gray-a4)] px-5 py-3",
        className,
      )}
      {...props}
    />
  );
}
