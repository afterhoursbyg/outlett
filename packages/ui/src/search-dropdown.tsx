import { Check, ChevronDown } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { MenuChevron, menuTriggerClass } from "./button";
import { cn } from "./utils";

export type SearchOption = { value: string; label: string; disabled?: boolean };
export type SearchGroup = { label?: string; options: SearchOption[] };

type Props = Pick<ComponentProps<"button">, "id" | "className" | "disabled" | "autoFocus" | "tabIndex" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid"> & {
  groups: SearchGroup[];
  selected: readonly string[];
  summary: ReactNode;
  multiple?: boolean;
  onSelect: (value: string) => void;
  triggerAppearance?: "menu" | "location";
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
};

export function SearchDropdown({ groups, selected, summary, multiple, onSelect, triggerRef, triggerAppearance = "menu", className, ...buttonProps }: Props) {
  const localTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? localTrigger;
  const popup = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string>();
  const normalized = query.trim().toLowerCase();
  const filtered = groups.map((group) => ({
    ...group,
    options: group.options.filter(({ label }) => label.toLowerCase().includes(normalized)),
  })).filter((group) => group.options.length > 0);
  const choices = filtered.flatMap((group) => group.options).filter((option) => !option.disabled);
  const highlighted = choices.some((option) => option.value === active) ? active : choices[0]?.value;
  const optionId = (value: string) => `${listId}-${encodeURIComponent(value)}`;

  function position() {
    const panel = popup.current;
    const rect = trigger.current?.getBoundingClientRect();
    if (!panel || !rect) return;
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const upwards = below < 260 && above > below;
    const width = Math.min(window.innerWidth - 16, Math.max(200, rect.width));
    panel.style.width = `${width}px`;
    panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    panel.style.maxHeight = `${Math.max(0, Math.min(320, upwards ? above : below))}px`;
    panel.style.top = upwards ? "auto" : `${rect.bottom + 4}px`;
    panel.style.bottom = upwards ? `${window.innerHeight - rect.top + 4}px` : "auto";
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, trigger]); // eslint-disable-line react-hooks/exhaustive-deps -- position only reads refs

  function show(initial = "") {
    if (!popup.current) return;
    setQuery(initial);
    setActive(initial ? undefined : selected[0]);
    position();
    popup.current.showPopover();
    setOpen(true);
    input.current?.focus();
  }

  function close(restoreFocus: boolean) {
    popup.current?.hidePopover();
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  function choose(value: string) {
    onSelect(value);
    if (!multiple) close(true);
  }

  return (
    <>
      <button {...buttonProps} ref={trigger} type="button" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => open ? close(true) : show()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          } else if (event.key.length === 1 && event.key !== " " && !event.altKey && !event.ctrlKey && !event.metaKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            show(event.key);
          }
        }}
        className={cn("inline-flex min-w-0 items-center justify-between gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive", className, triggerAppearance === "menu" && menuTriggerClass)}>
        <span className="truncate">{summary}</span>
        {triggerAppearance === "location"
          ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          : <MenuChevron open={open} />}
      </button>
      <div ref={popup} popover="auto" onToggle={(event) => setOpen(event.newState === "open")}
        className="fixed right-auto m-0 box-border overflow-hidden rounded-lg border bg-popover p-0 text-popover-foreground shadow-md open:flex open:flex-col"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) close(false);
        }}>
        <input ref={input} type="text" autoComplete="off" role="combobox" aria-label="Search options"
          aria-expanded={open} aria-controls={listId} aria-activedescendant={highlighted === undefined ? undefined : optionId(highlighted)}
          placeholder="Search options…" value={query}
          className="min-h-9 w-full shrink-0 border-b bg-transparent px-3 text-sm outline-none"
          onChange={(event) => { setQuery(event.target.value); setActive(undefined); }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close(true);
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (highlighted !== undefined) choose(highlighted);
            } else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && choices.length) {
              event.preventDefault();
              const at = choices.findIndex((option) => option.value === highlighted);
              const direction = event.key === "ArrowUp" ? -1 : 1;
              const next = choices[(at + direction + choices.length) % choices.length].value;
              setActive(next);
              document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
            }
          }} />
        {filtered.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground" role="status">No options found.</p>}
        <div id={listId} role="listbox" aria-label={buttonProps["aria-label"] ?? "Options"}
          aria-labelledby={buttonProps["aria-labelledby"]} aria-multiselectable={multiple}
          className="overflow-y-auto p-1">
          {filtered.map((group, index) => (
            <Fragment key={index}>
              {group.label && <p role="presentation" className="px-2 py-1 text-xs text-muted-foreground">{group.label}</p>}
              {group.options.map((option) => {
                const checked = selected.includes(option.value);
                return <div key={option.value} id={optionId(option.value)} role="option"
                  aria-selected={multiple ? undefined : checked} aria-checked={multiple ? checked : undefined} aria-disabled={option.disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => { if (!option.disabled) setActive(option.value); }}
                  onClick={(event) => {
                    event.preventDefault();
                    if (!option.disabled) choose(option.value);
                  }}
                  className={cn("flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm", highlighted === option.value && "bg-muted", option.disabled && "cursor-default opacity-50")}>
                  {multiple && <span aria-hidden="true" className={cn("flex size-4 shrink-0 items-center justify-center rounded border", checked && "border-primary bg-primary text-primary-foreground")}>{checked && <Check className="size-3" />}</span>}
                  <span className="flex-1">{option.label}</span>
                  {!multiple && checked && <Check className="size-4 text-primary" aria-hidden="true" />}
                </div>;
              })}
            </Fragment>
          ))}
        </div>
      </div>
    </>
  );
}
