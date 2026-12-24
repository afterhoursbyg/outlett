import { Children, Fragment, isValidElement, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { SearchDropdown } from "./search-dropdown";

export type SelectProps = ComponentProps<"select"> & { triggerAppearance?: "menu" | "location" };
type Option = { value: string; label: string; disabled?: boolean; hidden?: boolean };
type OptionGroup = { label: string; options: Option[] };

function optionText(children: ReactNode): string {
  return Children.toArray(children).filter((child) => typeof child === "string" || typeof child === "number").join("");
}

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
      value: String(child.props.value ?? optionText(child.props.children)),
      label: child.props.label ?? optionText(child.props.children),
      disabled: child.props.disabled,
      hidden: child.props.hidden,
    }];
  });
}

/** The original select remains the form field for validation, reset, and submission. */
export function ThemedSelect({ triggerAppearance, ...props }: SelectProps) {
  const entries = readOptions(props.children);
  const options = entries.flatMap((entry) => "options" in entry ? entry.options : [entry]);
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState("");
  const useNative = props.multiple || (props.size ?? 1) > 1;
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
        <SearchDropdown triggerAppearance={triggerAppearance} triggerRef={trigger} id={props.id} aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]}
          aria-invalid={props["aria-invalid"]} aria-describedby={props["aria-describedby"]} autoFocus={props.autoFocus}
          className={props.className} disabled={props.disabled} tabIndex={props.tabIndex}
          groups={entries.map((entry) => "options" in entry
            ? { ...entry, options: entry.options.filter((option) => !option.hidden && (option.value || !option.disabled)) }
            : { options: !entry.hidden && (entry.value || !entry.disabled) ? [entry] : [] })}
          selected={selected ? [selected.value] : []}
          summary={selected?.label ?? "Select an option"}
          onSelect={(value) => {
            const field = native.current;
            if (!field || field.value === value) return;
            field.value = value;
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }} />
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
