import { formatDateTime } from "@core/lib/format";
import type { OrderDetail } from "@outlett/types/billing";
import { MODES, round3, typeLabel } from "./order-display";

/** Only visible on paper (see globals.css): the bill, or one KOT for the kitchen. */
/** KOT heading time: dd/mm/yy and a 24-hour clock, in Indian time. */
const kotStamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

export function Receipt({
  order,
  what,
  outletName,
  subOutletName,
}: {
  order: OrderDetail;
  what: "bill" | { kot: number };
  outletName: string;
  subOutletName: string;
}) {
  const kot = what === "bill" ? null : what.kot;
  const lines = order.items.filter(
    (l) => !l.cancelled && (kot === null || l.kotNo === kot),
  );
  const where = order.tableName
    ? `Table ${order.tableName}`
    : typeLabel[order.type];
  const row = { display: "flex", justifyContent: "space-between" } as const;
  if (kot !== null) {
    const dashed = { borderTop: "1px dashed #000", margin: "6px 0 0", paddingTop: 6 } as const;
    const head = { textAlign: "center", fontSize: 14 } as const;
    const totalQty = round3(lines.reduce((s, l) => s + l.qty, 0));
    return (
      <div className="receipt">
        {/* Header lines share one size; only the order type and table are bold. */}
        {/* A later KOT for a table that is already eating: the kitchen adds these to what is out there. */}
        {order.type === "DINE_IN" && kot > 1 && <p style={head}>Running Table</p>}
        <p style={head}>{kotStamp.format(new Date(lines[0]?.createdAt ?? order.createdAt)).replace(",", "")}</p>
        <p style={head}>KOT - {kot}</p>
        <p style={{ ...head, fontWeight: 700 }}>{typeLabel[order.type]}</p>
        {order.type === "DINE_IN" && order.tableName && <p style={{ ...head, fontWeight: 700 }}>Table No: {order.tableName}</p>}
        <p style={dashed}>Created by: {order.createdByName}</p>
        <table style={{ ...dashed, width: "100%", borderBottom: "1px dashed #000", borderCollapse: "separate", borderSpacing: 0, paddingBottom: 6 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", width: "2.2em", fontWeight: 400 }}>No.</th>
              <th style={{ textAlign: "left", fontWeight: 400 }}>Item</th>
              <th style={{ textAlign: "right", fontWeight: 400 }}>Qty.</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id}>
                <td style={{ padding: "1px 0", verticalAlign: "top", fontSize: 14 }}>{i + 1}</td>
                <td style={{ padding: "1px 0", fontWeight: 700, fontSize: 14 }}>{l.name}{l.note && <div style={{ fontWeight: 400, fontSize: 11 }}>[{l.note}]</div>}</td>
                <td style={{ padding: "1px 0", textAlign: "right", verticalAlign: "top", fontSize: 14 }}>{l.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ textAlign: "right", marginTop: 4 }}>{totalQty}</p>
        {order.note && <p style={{ fontSize: 14, marginTop: 6 }}>Order Notes: {order.note}</p>}
      </div>
    );
  }
  return (
    <div className="receipt">
      <p style={{ textAlign: "center", fontWeight: 700, fontSize: 15 }}>
        {kot === null ? outletName : `KOT ${kot}`}
      </p>
      {kot === null && <p style={{ textAlign: "center" }}>{subOutletName}</p>}
      <p style={{ borderTop: "1px dashed #000", marginTop: 6, paddingTop: 6 }}>
        {kot === null ? "Bill" : "Order"} #{order.orderNo} · {where}
      </p>
      <p>
        {formatDateTime(order.billedAt ?? order.createdAt)} ·{" "}
        {order.createdByName}
      </p>
      {order.customerName && (
        <p>
          {order.customerName}
          {order.customerPhone && ` · ${order.customerPhone}`}
        </p>
      )}
      {order.persons && <p>Persons: {order.persons}</p>}
      {order.note && <p style={{ fontWeight: 700 }}>Note: {order.note}</p>}
      <table
        style={{
          width: "100%",
          borderTop: "1px dashed #000",
          borderBottom: "1px dashed #000",
          margin: "6px 0",
          borderCollapse: "collapse",
        }}
      >
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td style={{ padding: "2px 0" }}>{l.name}</td>
              <td
                style={{
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  padding: "2px 6px",
                }}
              >
                × {l.qty}
              </td>
              {kot === null && (
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {Number(l.amount).toFixed(2)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {kot === null && (
        <>
          <p style={row}>
            <span>Subtotal</span>
            <span>{Number(order.subtotal).toFixed(2)}</span>
          </p>
          {Number(order.discount) > 0 && (
            <p style={row}>
              <span>Discount</span>
              <span>− {Number(order.discount).toFixed(2)}</span>
            </p>
          )}
          {Number(order.packingCharge) > 0 && <p style={row}><span>Packing charge</span><span>{Number(order.packingCharge).toFixed(2)}</span></p>}
          {Number(order.tax) > 0 && <p style={row}><span>Tax</span><span>{Number(order.tax).toFixed(2)}</span></p>}
          {Number(order.roundOff) !== 0 && <p style={row}><span>Round off</span><span>{Number(order.roundOff).toFixed(2)}</span></p>}
          <p style={{ ...row, fontWeight: 700, fontSize: 14 }}>
            <span>Total</span>
            <span>₹ {Number(order.total).toFixed(2)}</span>
          </p>
          {Number(order.tip) > 0 && (
            <>
              <p style={row}><span>Tip</span><span>{Number(order.tip).toFixed(2)}</span></p>
              <p style={{ ...row, fontWeight: 700 }}><span>To pay</span><span>₹ {(Number(order.total) + Number(order.tip)).toFixed(2)}</span></p>
            </>
          )}
          {order.status === "SETTLED" && (
            <p style={row}>
              <span>Paid by</span>
              <span>
                {MODES.filter(([k]) => Number(order[k]) > 0)
                  .map(([, label]) => label)
                  .join(", ")}
              </span>
            </p>
          )}
          <p style={{ textAlign: "center", marginTop: 8 }}>
            Thank you. Visit again.
          </p>
        </>
      )}
    </div>
  );
}
