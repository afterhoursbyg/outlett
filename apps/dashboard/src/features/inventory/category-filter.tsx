"use client";

import { FormSelect } from "@ui/form-field";
import { usePathname, useRouter, useSearchParams } from "@outlett/api-client/router";

/** Category picker for the item catalog; a select scales better than one chip per category. */
export function CategoryFilter({ value, options }: { list?: unknown; value: string; options: { id: string; name: string; count: number }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <FormSelect
      value={value}
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value) next.set("category", e.target.value); else next.delete("category");
        next.delete("page");
        const qs = next.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      }}
      className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
    >
      <option value="">All categories</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.count})</option>)}
    </FormSelect>
  );
}
