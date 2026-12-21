import * as React from "react";

import { FormField } from "@ui/form-field";
import { cn } from "@ui/utils";

function InputControl({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} className={cn("flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50", className)} {...props} />;
}

function Input({ error, ...props }: React.ComponentProps<"input"> & { error?: string }) {
  return (
    <FormField error={error} describedBy={props["aria-describedby"]}>
      {(field) => <InputControl {...props} {...field} aria-invalid={field["aria-invalid"] ?? props["aria-invalid"]} />}
    </FormField>
  );
}

export { Input, InputControl };
