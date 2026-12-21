import { Moon } from "lucide-react";

import { cn } from "@ui/utils";

export function SettingsScreen({ dark, onThemeChange }: { dark: boolean; onThemeChange: (dark: boolean) => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6">
      <h1 className="text-xl font-semibold">Appearance</h1>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
          <Moon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Dark mode</span>
          <span className="block text-sm text-muted-foreground" id="theme-description">
            Saved on this device
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Dark mode"
          aria-describedby="theme-description"
          className="peer sr-only"
          checked={dark}
          onChange={(event) => onThemeChange(event.target.checked)}
        />
        <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-muted-foreground peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card">
          <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-background transition-transform", dark && "translate-x-5")} />
        </span>
      </label>
    </div>
  );
}
