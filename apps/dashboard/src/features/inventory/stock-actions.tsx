import { useState } from "react";
import { Loader2, Pencil } from "lucide-react";

import { initialActionState } from "@/shared/api/action-state";
import { labelClass, Status } from "@/shared/ui/form-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { SidePanel } from "@/shared/ui/side-panel";
import { Button } from "@ui/button";
import { Form } from "@ui/form";
import { IconAction } from "@ui/icon-action";
import { Input } from "@ui/input";
import { CloseOnSave, useFormAction } from "@ui/use-form-action";
import type { StockData } from "@outlett/types/dashboard/outlet/inventory-stock";
import { setStockQuantityAction } from "./api";

type StockRow = StockData["listed"][number];

export function StockActions({ outletSlug, subOutletId, item, canEdit, isOutletStore }: {
  outletSlug: string;
  subOutletId: string;
  item: StockRow;
  canEdit: boolean;
  isOutletStore: boolean;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex items-center justify-end gap-1">
      {canEdit && (
        <>
          <IconAction label="Edit stock" icon={Pencil} active={editing} aria-haspopup="dialog" onClick={() => setEditing(true)} />
          <SidePanel open={editing} title="Edit stock" subtitle={item.name} onClose={() => setEditing(false)}>
            <CloseOnSave.Provider value={() => setEditing(false)}>
              <StockQuantityForm outletSlug={outletSlug} subOutletId={subOutletId} item={item} isOutletStore={isOutletStore} />
            </CloseOnSave.Provider>
          </SidePanel>
        </>
      )}
      <RecordLogsButton outletSlug={outletSlug} kind="stock" id={item.id} name={item.name} />
    </div>
  );
}

function StockQuantityForm({ outletSlug, subOutletId, item, isOutletStore }: { outletSlug: string; subOutletId: string; item: StockRow; isOutletStore: boolean }) {
  // Keep the form consistent with the stock snapshot from when it opened.
  const [{ expectedQuantity, initialStock }] = useState(() => ({
    expectedQuantity: item.qtyOnHand,
    initialStock: isOutletStore && item.kind === "RAW_MATERIAL" && !item.hasMovements && Number(item.qtyOnHand) === 0,
  }));
  const { state, pending, onSubmit } = useFormAction(
    (_, data) => setStockQuantityAction(outletSlug, {
      subOutletId,
      itemId: item.id,
      quantity: data.get("quantity"),
      expectedQuantity,
      totalCost: data.get("totalCost") ?? undefined,
      reason: data.get("reason") ?? undefined,
    }),
    initialActionState,
  );

  return (
    <Form className="space-y-4" onSubmit={onSubmit}>
      <label className={labelClass}>
        {initialStock ? "Quantity" : "On hand"} ({item.baseUnit})
        <Input name="quantity" type="number" required min={initialStock ? "0.001" : "0"} max="99999999999.999" step="0.001" defaultValue={initialStock ? undefined : expectedQuantity} />
      </label>
      {initialStock ? (
        <label className={labelClass}>
          Total cost (₹)
          <Input name="totalCost" type="number" required min="0" max="99999999999.99" step="0.01" />
        </label>
      ) : (
        <label className={labelClass}>
          Reason
          <Input name="reason" required maxLength={500} pattern={String.raw`.*\S.*`} />
        </label>
      )}
      <Status state={state} />
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save stock</Button>
    </Form>
  );
}
