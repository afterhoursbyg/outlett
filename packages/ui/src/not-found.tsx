import { ArrowLeft, FileQuestion } from "lucide-react";
import { Button } from "@ui/button";

export function NotFoundPage({
  destination = "/",
  action = "Back to home",
  message = "This page may have moved or the address may be incorrect.",
}: {
  destination?: string;
  action?: string;
  message?: string;
}) {
  return (
    <main className="grid min-h-[70dvh] place-items-center px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center text-card-foreground sm:p-10">
        <FileQuestion aria-hidden="true" className="mx-auto mb-5 size-10 text-primary" />
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">{message}</p>
        <Button asChild className="mt-6">
          <a href={destination}><ArrowLeft aria-hidden="true" />{action}</a>
        </Button>
      </div>
    </main>
  );
}
