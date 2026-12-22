import { todayIST } from "@core/lib/format";
import { z } from "zod";
import { ApiProblem } from "../../../server/http";

export function readSalesRange(request: Request) {
  const query = new URL(request.url).searchParams;
  const today = todayIST();
  const from = query.get("salesDate") ?? today;
  const to = query.get("salesEnd") ?? from;
  if (!z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success || from < "0001-01-01" || from > to || to > today) {
    throw new ApiProblem(400, "Choose a valid sales date range ending today or earlier.");
  }
  return { from, to };
}
