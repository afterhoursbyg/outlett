import { ThemedSelect, type SelectProps } from "./select";
import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";
import type { FieldErrors } from "react-hook-form";

export const FormErrors = createContext<FieldErrors | null>(null);

type FieldAttributes = {
  "data-validation-field"?: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

export function FormField({ error, describedBy, children }: {
  error?: string;
  describedBy?: string;
  children: (attributes: FieldAttributes) => ReactNode;
}) {
  const errors = useContext(FormErrors);
  const key = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const errorId = `field-error-${key}`;
  const validationMessage = errors?.[key]?.message;
  const message = typeof validationMessage === "string" ? validationMessage : error;
  const control = children({
    "data-validation-field": errors ? key : undefined,
    "aria-invalid": message ? true : undefined,
    "aria-describedby": [describedBy, message ? errorId : undefined].filter(Boolean).join(" ") || undefined,
  });

  return (
    <>
      {control}
      {message && <span id={errorId} role="alert" data-form-field-error className="block text-xs font-medium text-red-700 dark:text-red-400">{message}</span>}
    </>
  );
}

export function FormInput(props: ComponentProps<"input">) {
  if (props.type === "hidden") return <input {...props} />;
  return <FormField describedBy={props["aria-describedby"]}>{(field) =>
    <input {...props} {...field} aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} />
  }</FormField>;
}

export function FormSelect(props: SelectProps) {
  return <FormField describedBy={props["aria-describedby"]}>{(field) =>
    <ThemedSelect {...props} {...field} aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} />
  }</FormField>;
}

export function FormTextarea(props: ComponentProps<"textarea">) {
  return <FormField describedBy={props["aria-describedby"]}>{(field) =>
    <textarea {...props} {...field} aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} />
  }</FormField>;
}
