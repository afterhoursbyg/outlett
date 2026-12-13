import { z } from "zod";
import { missing, respond } from "@/server/http";
import { getDineInMenu } from "@outlett/services/dine-in-menu";

export function GET(_request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  return respond(async () => {
    const table = z.uuid().safeParse((await params).tableId);
    if (!table.success) missing();
    const menu = await getDineInMenu(table.data);
    if (!menu) missing();
    return menu;
  });
}
