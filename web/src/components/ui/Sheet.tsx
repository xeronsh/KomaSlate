import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Theme } from "@radix-ui/themes";
import { X } from "@phosphor-icons/react";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetPortal = DialogPrimitive.Portal;

/** Dimmed darkroom backdrop beneath slide-over drawers. */
export const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn("fixed inset-0 z-drawer bg-black/60 backdrop-blur-[2px] ks-animate-fade-in", className)}
    {...props}
  />
));
SheetOverlay.displayName = "SheetOverlay";

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Drawer width: "md" = 440px (Inspector/Cast/Copilot), "lg" = 560px (Settings). */
  size?: "md" | "lg";
  /** Show top-right close button (defaults to true). */
  showCloseButton?: boolean;
}

/** Right-side slide-over drawer styled with @radix-ui/themes panel tokens. */
export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ className, children, size = "md", showCloseButton = true, onOpenAutoFocus, ...props }, ref) => (
  <SheetPortal>
    <SheetOverlay />
    <Theme hasBackground={false} asChild>
      <DialogPrimitive.Content
        ref={ref}
        onOpenAutoFocus={(e) => {
          onOpenAutoFocus?.(e);
          if (!e.defaultPrevented) {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
          }
        }}
        className={cn(
          "fixed inset-y-0 right-0 z-drawer flex w-full flex-col overscroll-contain",
          "border-l border-[var(--gray-a5)] bg-[var(--color-panel-solid)] text-ink backdrop-blur-xl shadow-[var(--shadow-6)]",
          "ks-animate-sheet focus:outline-none",
          size === "lg" ? "max-w-[560px]" : "max-w-[440px]",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="关闭抽屉"
              className="absolute right-3.5 top-3.5 text-muted hover:text-ink"
            >
              <X className="size-4" />
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </Theme>
  </SheetPortal>
));
SheetContent.displayName = "SheetContent";

/** Sticky drawer header with bottom hairline divider. */
export function SheetHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col gap-1 border-b border-[var(--gray-a4)] px-5 py-3.5 pr-12",
        className,
      )}
      {...props}
    />
  );
}

/** Accessible drawer heading. */
export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold text-ink", className)}
    {...props}
  />
));
SheetTitle.displayName = "SheetTitle";

/** Accessible drawer subtitle. */
export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-xs text-muted", className)}
    {...props}
  />
));
SheetDescription.displayName = "SheetDescription";

/** Scrollable drawer body container. */
export function SheetBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex-1 overflow-y-auto px-5 py-4", className)} {...props} />;
}

/** Sticky drawer footer action bar with top hairline divider. */
export function SheetFooter({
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
