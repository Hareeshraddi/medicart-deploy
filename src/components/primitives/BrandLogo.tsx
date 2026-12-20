import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  subtitle?: string;
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Original MEDICART geometric seal mark — architectural precision cross nested inside a rounded capsule frame.
 */
export function BrandMark({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="7"
        fill={inverted ? "#FFFFFF" : "#1C3A2E"}
      />
      <rect
        x="13.5"
        y="7.5"
        width="5"
        height="17"
        rx="1.2"
        fill={inverted ? "#141619" : "#FAFAF8"}
      />
      <rect
        x="7.5"
        y="13.5"
        width="17"
        height="5"
        rx="1.2"
        fill={inverted ? "#141619" : "#FAFAF8"}
      />
      <circle
        cx="23.5"
        cy="8.5"
        r="2"
        fill={inverted ? "#1C3A2E" : "#C7DFD1"}
      />
    </svg>
  );
}

export function BrandLogo({
  subtitle,
  inverted = false,
  compact = false,
  className,
}: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <BrandMark inverted={inverted} className={compact ? "h-6 w-6" : "h-7 w-7"} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-sans text-[15px] font-semibold tracking-[0.14em]",
            inverted ? "text-white" : "text-ink"
          )}
        >
          MEDICART
        </span>
        {subtitle && (
          <span
            className={cn(
              "mt-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.16em]",
              inverted ? "text-neutral-400" : "text-ink-subtle"
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
