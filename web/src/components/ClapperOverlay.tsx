import { useEffect } from "react";
import { FilmSlate, X } from "@phosphor-icons/react";
import { playClapperSnap } from "../lib/clapperAudio";
import { useStudioStore } from "../stores/studioStore";
import { Button } from "./ui/Button";

const CLAPPER_AUTO_CLOSE_MS = 750;

const CHEVRON_TOP_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, var(--ks-amber) 0 14px, #09090b 14px 28px)",
};

const CHEVRON_BASE_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(45deg, var(--ks-amber) 0 14px, #09090b 14px 28px)",
};

/**
 * Filmmaker Easter egg production slate overlay.
 * Snaps for ~650ms with synthesized wooden clap and closes automatically at 750ms.
 */
export function ClapperOverlay() {
  const clapper = useStudioStore((s) => s.clapper);
  const closeClapper = useStudioStore((s) => s.closeClapper);

  useEffect(() => {
    if (!clapper.open) return;
    playClapperSnap();

    const timer = window.setTimeout(() => {
      closeClapper();
    }, CLAPPER_AUTO_CLOSE_MS);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeClapper();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [clapper.open, clapper.take, closeClapper]);

  if (!clapper.open) return null;

  const takeFormatted = String(Math.max(1, clapper.take)).padStart(2, "0");

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`场记板打板 SCENE 01 TAKE ${takeFormatted}`}
      onClick={closeClapper}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] overflow-visible"
      >
        {/* Top Animated Diagonal Clapper Hinge Arm */}
        <div
          aria-hidden="true"
          className="ks-clapper-arm h-4 w-full rounded-t-md border border-border-strong shadow-specular"
          style={CHEVRON_TOP_STYLE}
        />

        {/* Lower Slate Body */}
        <div className="rounded-b-lg border border-t-0 border-border-strong bg-surface-elevated shadow-modal overflow-hidden">
          <div
            aria-hidden="true"
            className="h-3.5 w-full border-b border-hairline"
            style={CHEVRON_BASE_STYLE}
          />

          <div className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FilmSlate className="size-4 text-amber shrink-0" weight="duotone" />
                <span className="font-mono text-xs tracking-wider text-muted truncate">
                  KOMASLATE · PRODUCTION SLATE
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={closeClapper}
                aria-label="关闭场记板"
                className="text-muted hover:text-ink shrink-0"
              >
                <X className="size-3.5" />
              </Button>
            </div>

            <div className="font-mono text-base font-semibold tracking-tight text-ink tabular-nums">
              SCENE 01 · TAKE {takeFormatted} · 24 FPS
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-hairline pt-2.5">
              <span className="text-sm text-muted truncate">{clapper.sceneLabel}</span>
              <span className="font-mono text-xs text-amber tabular-nums shrink-0">
                ACTION
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
