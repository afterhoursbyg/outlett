"use client";

import { Tooltip } from "@ui/tooltip";

/**
 * The dashboard's tooltip, opened below the control by default (table cards and the top bar
 * leave no room above). It moves to another side by itself when it would not fit.
 */
export function Tip({ label, side = "bottom", children }: { label: React.ReactNode; side?: "right" | "bottom" | "left"; children: React.ReactNode }) {
  return <Tooltip content={label} side={side}>{children}</Tooltip>;
}
