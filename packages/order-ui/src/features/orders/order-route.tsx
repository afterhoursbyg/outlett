import { Navigate, useParams, useSearchParams } from "react-router";
import { NotFoundPage } from "@ui/not-found";
import { orderTypeSchema } from "@outlett/validators/billing";
import { useBilling } from "../../shared/outlet-session";
import { OrderScreen } from "./order-screen";

export function OrderRoute() {
  const { orderId } = useParams<{ orderId: string }>();
  const [search] = useSearchParams();
  const { base, canStartOrder, defaultOrderType } = useBilling();
  const kot = search.get("kot");
  const autoPrintKot = kot && /^[1-9]\d{0,5}$/.test(kot) ? Number(kot) : undefined;
  if (orderId) return /^[0-9a-f-]{36}$/i.test(orderId)
    ? <OrderScreen key={orderId} orderId={orderId} autoPrintKot={autoPrintKot} autoPrint={search.get("print") === "bill"} showAmounts={search.get("view") === "bill"} editBill={search.get("edit") === "bill"} />
    : <NotFoundPage />;
  if (!defaultOrderType) return <Navigate replace to={base} />;
  const type = orderTypeSchema.safeParse(search.get("type") ?? defaultOrderType);
  if (!type.success) return <NotFoundPage />;
  if (!canStartOrder(type.data)) return <Navigate replace to={base} />;
  const table = search.get("table");
  const tableId = table && /^[0-9a-f-]{36}$/i.test(table) ? table : undefined;
  return <OrderScreen key={`${type.data}:${tableId ?? ""}`} orderId={null} initialType={type.data} initialTableId={tableId} />;
}

