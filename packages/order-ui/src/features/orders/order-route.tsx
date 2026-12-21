import { Navigate, useParams, useSearchParams } from "react-router";
import { NotFoundPage } from "@ui/not-found";
import { orderTypeSchema } from "@outlett/validators/billing";
import { useBilling } from "../../shared/outlet-session";
import { OrderScreen } from "./order-screen";

export function OrderRoute() {
  const { orderId } = useParams<{ orderId: string }>();
  const [search] = useSearchParams();
  const { base, can } = useBilling();
  if (orderId) return /^[0-9a-f-]{36}$/i.test(orderId)
    ? <OrderScreen key={orderId} orderId={orderId} autoPrint={search.get("print") === "bill"} showAmounts={search.get("view") === "bill"} editBill={search.get("edit") === "bill"} />
    : <NotFoundPage />;
  if (!can("order:take")) return <Navigate replace to={base} />;
  const type = orderTypeSchema.safeParse(search.get("type") ?? "TAKEAWAY");
  if (!type.success) return <NotFoundPage />;
  const table = search.get("table");
  const tableId = table && /^[0-9a-f-]{36}$/i.test(table) ? table : undefined;
  return <OrderScreen key={`${type.data}:${tableId ?? ""}`} orderId={null} initialType={type.data} initialTableId={tableId} />;
}

