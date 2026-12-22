import { useEffect } from "react";
import { useParams } from "react-router";
import { Button } from "@ui/button";
import { NotFoundPage } from "@ui/not-found";
import { dineInMenuUrl } from "./dine-in-origin";

export function LegacyDineInRedirect() {
  const { tableId } = useParams();
  const target = tableId ? dineInMenuUrl(tableId) : undefined;
  useEffect(() => {
    if (target) window.location.replace(target);
  }, [target]);
  if (!target) return <NotFoundPage message="Scan the QR code on your table to open the menu." />;
  return <main className="mx-auto max-w-2xl p-6"><Button asChild><a href={target}>Open dine-in menu</a></Button></main>;
}
