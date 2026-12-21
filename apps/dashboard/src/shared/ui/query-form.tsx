import type { ComponentProps } from "react";
import { useSearchParams } from "react-router";
import { Form } from "@ui/form";

export function QueryForm(props: Omit<ComponentProps<typeof Form>, "onSubmit">) {
  const [, setSearchParams] = useSearchParams();
  return (
    <Form {...props} onSubmit={(data) => {
      const query = new URLSearchParams();
      for (const [key, value] of data) {
        if (typeof value === "string") query.append(key, value);
      }
      setSearchParams(query);
    }} />
  );
}
