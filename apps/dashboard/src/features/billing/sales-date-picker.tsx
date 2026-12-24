import { Form } from "@ui/form";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { todayIST } from "@core/lib/format";
import type { SalesDateRange } from "@outlett/types/billing";
import { Button, MenuChevron, menuTriggerClass } from "@ui/button";
import { Input } from "@ui/input";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import { cn } from "@ui/utils";

import { salesPeriodLabel, salesPresets } from "./sales-period";

export function SalesDatePicker({ selected }: { selected: SalesDateRange }) {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState<SalesDateRange>({ from: "", to: "" });
  const popoverId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstOption = useRef<HTMLButtonElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const today = todayIST();
  const presets = salesPresets(today);
  const activePreset = presets.find(({ from, to }) => selected.from === from && selected.to === to);
  const label = salesPeriodLabel(selected, selected.from.slice(0, 4) !== today.slice(0, 4));
  const canApply = !!draft.from && !!draft.to && draft.from <= draft.to && draft.to <= today;

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) (custom ? startInput : firstOption).current?.focus();
  }, [open, custom]);

  function select(range: SalesDateRange) {
    const next = new URLSearchParams(params);
    if (range.from === today && range.to === today) next.delete("salesDate");
    else next.set("salesDate", range.from);
    if (range.to === range.from) next.delete("salesEnd");
    else next.set("salesEnd", range.to);
    setParams(next, { preventScrollReset: true });
    setOpen(false);
    trigger.current?.focus();
  }

  const option = "flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div className="relative" ref={root}>
      <Button
        ref={trigger}
        variant="outline"
        type="button"
        className={cn("min-w-26 justify-between", menuTriggerClass)}
        aria-label={`Sales period, ${label}`}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => { setCustom(false); setOpen(!open); }}
      >
        <CalendarDays aria-hidden="true" className="size-4" />
        {label}
        <MenuChevron open={open} />
      </Button>
      {open && (
        <div id={popoverId} className="absolute top-full right-0 z-30 mt-2 w-52 max-w-[calc(100vw-6rem)] rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-lg">
          <span aria-hidden="true" className="absolute -top-[5px] right-8 size-2.5 rotate-45 border-t border-l bg-popover" />
          {custom ? (
            <Form className="relative space-y-2 px-1.5 pb-1.5" onSubmit={() => { if (canApply) select(draft); }}>
              <Button type="button" variant="ghost" size="sm" className="-ml-1" onClick={() => setCustom(false)}><ArrowLeft /> Presets</Button>
              <label className="block text-xs font-medium">
                Start date
                <Input ref={startInput} type="date" min="0001-01-01" max={today} value={draft.from} required className="mt-1 w-full" onChange={(event) => {
                  const from = event.target.value;
                  setDraft({ from, to: draft.to >= from ? draft.to : from });
                }} />
              </label>
              <label className="block text-xs font-medium">
                End date
                <Input type="date" min={draft.from || "0001-01-01"} max={today} value={draft.to} required className="mt-1 w-full" onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
              </label>
              <Button type="submit" size="sm" className="w-full" disabled={!canApply}>Apply range</Button>
            </Form>
          ) : (
            <RadioGroup aria-label="Sales period options" value={activePreset?.label ?? "custom"} className="relative divide-y"
              onValueChange={(value) => {
                const preset = presets.find(({ label }) => label === value);
                if (preset) select(preset);
                else { setDraft(selected); setCustom(true); }
              }}>
              {presets.map((preset, index) => (
                <RadioGroupItem key={preset.label} ref={index === 0 ? firstOption : undefined} appearance="menu" value={preset.label}
                  onClick={() => { if (activePreset === preset) select(preset); }}
                  className={cn(option, "data-[state=checked]:bg-muted data-[state=checked]:font-medium data-[state=checked]:text-primary")}>
                  {preset.label}
                </RadioGroupItem>
              ))}
              <RadioGroupItem appearance="menu" value="custom"
                onClick={() => { if (!activePreset) { setDraft(selected); setCustom(true); } }}
                className={cn(option, "data-[state=checked]:bg-muted data-[state=checked]:font-medium data-[state=checked]:text-primary")}>
                Custom Range
              </RadioGroupItem>
            </RadioGroup>
          )}
        </div>
      )}
    </div>
  );
}
