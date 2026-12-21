import { z } from "zod";
import { missing, respond } from "../../../server/http";
import { getDineInMenu } from "../services/dine-in-menu";

export function GET(_request: Request, { params }: { params: { tableId: string } }) {
  return respond(async () => {
    const table = z.uuid().safeParse(params.tableId);
    if (!table.success) missing();
    const menu = await getDineInMenu(table.data);
    if (!menu) missing();
    return menu;
  });
}
