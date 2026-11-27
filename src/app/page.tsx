import { CheckCircle2, Database, Palette, PanelsTopLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

const foundations = [
  { icon: Database, label: "PostgreSQL + Drizzle" },
  { icon: Palette, label: "Centralized theme tokens" },
  { icon: PanelsTopLeft, label: "shadcn component system" },
];

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section className="w-full max-w-2xl rounded-xl border bg-card p-8 shadow-sm sm:p-10">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </div>
        <p className="mb-2 text-sm font-medium text-primary">Outlett Inventory</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Project foundation is ready.</h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-muted-foreground">
          The database, design tokens, and component foundation are configured. Inventory workflows can now be built on a clean baseline.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {foundations.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-3 rounded-lg border bg-background p-3 text-sm font-medium">
              <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
              {label}
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button>Primary action</Button>
          <Button variant="outline">Secondary action</Button>
        </div>
      </section>
    </main>
  );
}
