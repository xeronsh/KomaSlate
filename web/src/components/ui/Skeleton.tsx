import * as React from "react";
import type { AspectRatio } from "@komaslate/shared";
import { cn } from "../../lib/cn";
import { aspectRatioCss } from "../../lib/timecode";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}

/** Darkroom compositor-only shimmer placeholder block. */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-md bg-sunken ks-shimmer", className)}
      {...props}
    />
  );
}

export interface ProjectCardSkeletonProps {
  className?: string;
}

/** Content-mirrored 16:9 project card skeleton matching HomePage grid cards. */
export function ProjectCardSkeleton({ className }: ProjectCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-lg border border-hairline bg-surface shadow-specular overflow-hidden flex flex-col",
        className,
      )}
    >
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="p-3.5 flex flex-col gap-2">
        <Skeleton className="h-4 w-3/5 rounded-sm" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-3 w-14 rounded-sm" />
          <Skeleton className="h-3 w-10 rounded-sm" />
          <Skeleton className="h-3 w-10 rounded-sm" />
        </div>
      </div>
    </div>
  );
}

export interface ShotCardSkeletonProps {
  aspectRatio?: AspectRatio;
  compact?: boolean;
  className?: string;
}

/** Content-mirrored shot card skeleton matching ShotCard geometry. */
export function ShotCardSkeleton({
  aspectRatio = "16:9",
  compact = false,
  className,
}: ShotCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col rounded-md border border-hairline bg-surface shadow-specular overflow-hidden",
        className,
      )}
    >
      <div
        className="relative w-full bg-sunken overflow-hidden shrink-0 ks-shimmer"
        style={{ aspectRatio: aspectRatioCss(aspectRatio) }}
      >
        <div className="absolute top-2 left-2 h-5 w-16 rounded-sm bg-surface/60 border border-hairline" />
      </div>

      {!compact ? (
        <div className="p-3.5 flex flex-col gap-2 flex-1">
          <Skeleton className="h-3.5 w-full rounded-sm" />
          <Skeleton className="h-3.5 w-4/5 rounded-sm" />
          <Skeleton className="h-3 w-2/3 rounded-sm" />
          <div className="pt-1 flex items-center gap-2">
            <Skeleton className="h-3 w-12 rounded-sm" />
            <Skeleton className="h-3 w-12 rounded-sm" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface StudioSkeletonProps {
  aspectRatio?: AspectRatio;
}

const STUDIO_SKELETON_COUNT = [0, 1, 2, 3, 4, 5];

/** Full-workspace skeleton mirroring TopBar, SubToolbar, 6-card ContactSheet, and floating AnimaticRail dock. */
export function StudioSkeleton({ aspectRatio = "16:9" }: StudioSkeletonProps) {
  return (
    <div
      aria-label="正在加载摄影暗房"
      className="h-screen flex flex-col bg-ground text-ink overflow-hidden"
    >
      {/* TopBar (48px / h-12) */}
      <div className="h-12 shrink-0 border-b border-hairline bg-ground/90 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Skeleton className="h-7 w-16 rounded-md" />
          <div className="h-4 w-px bg-hairline" />
          <Skeleton className="h-6 w-24 rounded-md" />
          <Skeleton className="hidden sm:block h-4 w-32 rounded-sm" />
        </div>

        <div className="hidden md:flex flex-1 justify-center max-w-sm">
          <Skeleton className="h-7 w-64 rounded-full" />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Skeleton className="h-7 w-14 rounded-md" />
          <Skeleton className="h-7 w-14 rounded-md" />
          <Skeleton className="h-7 w-7 rounded-md" />
          <Skeleton className="h-7 w-20 rounded-md" />
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
      </div>

      {/* SubToolbar (44px / h-11) */}
      <div className="h-11 shrink-0 px-5 border-b border-hairline bg-ground flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-56 rounded-md" />
          <Skeleton className="hidden sm:block h-3.5 w-20 rounded-sm" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="hidden md:block h-3.5 w-28 rounded-full" />
          <Skeleton className="h-7 w-7 rounded-md" />
          <Skeleton className="h-7 w-20 rounded-md" />
        </div>
      </div>

      {/* ContactSheet 6-card Grid */}
      <div className="flex-1 min-h-0 overflow-hidden p-5 pb-24">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STUDIO_SKELETON_COUNT.map((idx) => (
            <ShotCardSkeleton key={idx} aspectRatio={aspectRatio} />
          ))}
        </div>
      </div>

      {/* Floating AnimaticRail Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-rail w-[min(94vw,760px)] rounded-full bg-dock-bg backdrop-blur-xl border border-border-strong shadow-dock px-3.5 py-2 flex items-center gap-3">
        <div className="flex items-center gap-1 shrink-0">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="size-7 rounded-full" />
        </div>
        <Skeleton className="hidden sm:block h-3.5 w-28 rounded-sm shrink-0" />
        <Skeleton className="flex-1 h-2 rounded-full" />
        <Skeleton className="h-3.5 w-24 rounded-sm shrink-0" />
        <Skeleton className="size-7 rounded-full shrink-0" />
      </div>
    </div>
  );
}
