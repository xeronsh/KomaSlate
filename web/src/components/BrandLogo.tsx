import { cn } from "../lib/cn";

export interface BrandLogoProps {
  /** Compact ("sm") for Studio TopBar, default ("md") for Home TopBar. */
  size?: "sm" | "md";
  /** Render the italic editorial wordmark alongside the slate mark. */
  showWordmark?: boolean;
  className?: string;
}

/** KomaSlate storyboard clapper mark paired with editorial Instrument Serif wordmark. */
export function BrandLogo({
  size = "md",
  showWordmark = true,
  className,
}: BrandLogoProps) {
  const isSm = size === "sm";

  return (
    <span className={cn("inline-flex items-center gap-2 shrink-0 select-none", className)}>
      <img
        src="/brand/komaslate-mark.png"
        width={isSm ? 24 : 28}
        height={isSm ? 24 : 28}
        alt="KomaSlate"
        className={cn(
          "rounded-md border border-hairline object-cover shrink-0",
          isSm ? "size-6" : "size-7",
        )}
      />
      {showWordmark ? (
        <span
          translate="no"
          className={cn(
            "font-wordmark italic tracking-tight text-ink leading-none",
            isSm ? "text-lg" : "text-xl",
          )}
        >
          Koma<span className="text-muted">Slate</span>
        </span>
      ) : null}
    </span>
  );
}
