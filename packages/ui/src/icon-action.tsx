"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import * as React from "react";

import { Button } from "@ui/button";
import { Tooltip } from "@ui/tooltip";
import { cn } from "@ui/utils";

const tones = {
  default: "text-muted-foreground hover:text-foreground",
  danger: "text-red-600 hover:bg-red-50 hover:text-red-700",
  success: "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800",
  warning: "text-amber-700 hover:bg-amber-50 hover:text-amber-800",
} as const;

/**
 * Icon-only row action with a tooltip. The label is both the tooltip and the
 * accessible name. When disabled, `disabledReason` (if given) is shown instead,
 * and the tooltip still opens because it is attached to a focusable wrapper.
 */
export function IconAction({
  label,
  icon: Icon,
  tone = "default",
  pending = false,
  disabled = false,
  disabledReason,
  active = false,
  badge,
  asChild = false,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & {
  label: string;
  icon: LucideIcon;
  tone?: keyof typeof tones;
  pending?: boolean;
  disabledReason?: string;
  /** Pressed look, for toggles such as an open editor. */
  active?: boolean;
  /** Small count shown on the icon, e.g. how many advances exist. */
  badge?: number;
  /** Render the child (e.g. a Link) as the button; the icon is placed inside it. */
  asChild?: boolean;
  children?: React.ReactElement<{ children?: React.ReactNode }>;
}) {
  const isDisabled = disabled || pending;
  const glyph = pending ? <Loader2 className="animate-spin" /> : <Icon />;
  const icon = badge ? (
    <span className="relative inline-flex">
      {glyph}
      <span aria-hidden className="absolute -right-2 -top-1.5 min-w-3.5 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-3.5 text-primary-foreground">{badge}</span>
    </span>
  ) : glyph;
  const button = (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={isDisabled}
      asChild={asChild}
      className={cn("size-8 rounded-sm", tones[tone], active && "bg-accent text-accent-foreground", className)}
      {...props}
    >
      {asChild && children ? React.cloneElement(children, { children: icon }) : icon}
    </Button>
  );
  if (isDisabled) {
    // Disabled buttons get no pointer events, so the tooltip hangs off a wrapper.
    return (
      <Tooltip content={pending ? label : disabledReason ?? label}>
        <span tabIndex={0} className="inline-flex rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">{button}</span>
      </Tooltip>
    );
  }
  return <Tooltip content={label}>{button}</Tooltip>;
}
