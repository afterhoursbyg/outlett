import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

import { FormField } from "@ui/form-field";
import { InputControl } from "@ui/input";
import { cn } from "@ui/utils";

type PasswordInputProps = Omit<ComponentProps<"input">, "type"> & {
  label?: ReactNode;
  error?: string;
  labelClassName?: string;
};

export function PasswordInput({ className, inputMode, disabled, id, label, labelClassName, error, ...props }: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const secret = inputMode === "numeric" ? "PIN" : "password";
  const toggleLabel = `${visible ? "Hide" : "Show"} ${secret}`;
  const Icon = visible ? EyeOff : Eye;

  const control = (
    <FormField error={error} describedBy={props["aria-describedby"]}>
      {(field) => (
        <span data-password-control className={cn("relative block", className)}>
          <InputControl
            {...props}
            {...field}
            aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]}
            id={inputId}
            disabled={disabled}
            inputMode={inputMode}
            type={visible ? "text" : "password"}
            spellCheck={false}
            autoCapitalize="none"
            className="pr-10 [font-family:inherit] [letter-spacing:inherit]"
          />
          <button
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            disabled={disabled}
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        </span>
      )}
    </FormField>
  );

  if (!label) return control;
  return (
    <span className="block">
      <label htmlFor={inputId} className={cn("block text-sm font-medium", labelClassName)}>{label}</label>
      {control}
    </span>
  );
}
