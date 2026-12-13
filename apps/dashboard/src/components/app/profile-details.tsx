/** Label / value rows for the profile page, e.g. "Name   Mehul Kataria". */
export function ProfileDetails({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="space-y-3">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[8rem_1fr] gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="min-w-0 break-words font-medium">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
