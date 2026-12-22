import * as Radio from "@radix-ui/react-radio-group";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "./utils";

export const RadioGroup = Radio.Root;

export function RadioGroupItem({ className, children, appearance = "circle", ...props }: ComponentProps<typeof Radio.Item> & {
  appearance?: "circle" | "menu";
}) {
  return (
    <Radio.Item {...props} className={cn(
      appearance === "circle" && "inline-grid size-4 shrink-0 place-items-center rounded-full border border-input bg-background text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-[state=checked]:border-primary",
      className,
    )}>
      {children}
      <Radio.Indicator className={appearance === "circle" ? "size-2 rounded-full bg-current" : undefined}>
        {appearance === "menu" && <Check className="size-4" aria-hidden="true" />}
      </Radio.Indicator>
    </Radio.Item>
  );
}
