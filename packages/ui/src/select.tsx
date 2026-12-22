import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Children, Fragment, isValidElement, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { cn } from "./utils";

type SelectProps = ComponentProps<"select">;
type Option = { value: string; label: ReactNode; disabled?: boolean; hidden?: boolean };
type OptionGroup = { label: string; options: Option[] };

function readOptions(children: ReactNode): (Option | OptionGroup)[] {
  return Children.toArray(children).flatMap((child): (Option | OptionGroup)[] => {
    if (!isValidElement<ComponentProps<"option"> & { label?: string }>(child)) return [];
    if (child.type === Fragment) return readOptions(child.props.children);
    if (child.type === "optgroup") {
      const options = readOptions(child.props.children).filter((entry): entry is Option => "value" in entry);
      return [{ label: child.props.label ?? "", options: options.map((option) => ({ ...option, disabled: child.props.disabled || option.disabled })) }];
    }
    if (child.type !== "option") return [];
    return [{
      value: String(child.props.value ?? child.props.children ?? ""),
      label: child.props.label ?? child.props.children,
      disabled: child.props.disabled,
      hidden: child.props.hidden,
    }];
  });
}

const encode = (value: string) => `option:${value}`;

function SelectOption({ option }: { option: Option }) {
  if (option.hidden || (!option.value && option.disabled)) return null;
  return (
    <Select.Item value={encode(option.value)} disabled={option.disabled}
      className="relative flex min-h-8 cursor-default select-none items-center rounded-md py-1.5 pl-2 pr-8 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted data-[state=checked]:bg-muted data-[state=checked]:font-medium data-[state=checked]:text-primary">
      <Select.ItemText>{option.label}</Select.ItemText>
      <Select.ItemIndicator className="absolute right-2 inline-flex text-primary"><Check className="size-4" /></Select.ItemIndicator>
    </Select.Item>
  );
}

/** The original select remains the form field for validation, reset, and submission. */
export function ThemedSelect(props: SelectProps) {
  const entries = readOptions(props.children);
  const options = entries.flatMap((entry) => "options" in entry ? entry.options : [entry]);
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState("");
  const useNative = props.multiple || (props.size ?? 1) > 1 || options.length > 30;
  const currentValue = props.value === undefined ? selection : String(props.value);
  const selected = options.find(({ value }) => value === currentValue);

  useLayoutEffect(() => {
    const field = native.current;
    if (field) setSelection(field.value);
  }, [props.value, props.defaultValue, props.children, useNative]);

  useLayoutEffect(() => {
    const field = native.current;
    const form = field?.form;
    if (!field || !form) return;
    const reset = () => queueMicrotask(() => setSelection(field.value));
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [props.form]);

  return (
    <>
      {!useNative && (
        <Select.Root value={selected ? encode(selected.value) : ""} disabled={props.disabled} required={props.required}
          onValueChange={(value) => {
            const field = native.current;
            if (!field) return;
            field.value = value.slice("option:".length);
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }}>
          <Select.Trigger ref={trigger} id={props.id} aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]}
            aria-invalid={props["aria-invalid"]} aria-describedby={props["aria-describedby"]} autoFocus={props.autoFocus}
            className={cn("inline-flex min-w-0 items-center justify-between gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive", props.className)}>
            <Select.Value placeholder="Select an option">{selected && <span className="truncate">{selected.label}</span>}</Select.Value>
            <Select.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted-foreground" /></Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content position="popper" sideOffset={4}
              onEscapeKeyDown={(event) => event.stopPropagation()}
              className="z-[110] max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] max-w-[var(--radix-select-content-available-width)] overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md">
              <Select.ScrollUpButton className="flex justify-center py-1"><ChevronUp className="size-4" /></Select.ScrollUpButton>
              <Select.Viewport className="p-1">
                {entries.map((entry, index) => "options" in entry ? (
                  <Select.Group key={entry.label}>
                    <Select.Label className="px-2 py-1 text-xs text-muted-foreground">{entry.label}</Select.Label>
                    {entry.options.map((option) => <SelectOption key={option.value} option={option} />)}
                  </Select.Group>
                ) : <SelectOption key={index} option={entry} />)}
              </Select.Viewport>
              <Select.ScrollDownButton className="flex justify-center py-1"><ChevronDown className="size-4" /></Select.ScrollDownButton>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
      )}
      <select
        {...props}
        ref={native}
        id={useNative ? props.id : undefined}
        className={useNative ? props.className : "sr-only"}
        aria-hidden={useNative ? props["aria-hidden"] : true}
        tabIndex={useNative ? props.tabIndex : -1}
        autoFocus={useNative ? props.autoFocus : false}
        onFocus={(event) => {
          if (!useNative) trigger.current?.focus();
          props.onFocus?.(event);
        }}
        onChange={(event) => {
          setSelection(event.currentTarget.value);
          props.onChange?.(event);
        }}
      />
    </>
  );
}
