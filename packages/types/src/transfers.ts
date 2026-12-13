export type PendingReturn = {
  id: string;
  transfer_no: string;
  to_name: string;
  receiver_name: string | null;
  reason: string | null;
  responded_at: string;
  lines: { name: string; unit: string; qty: string }[];
};

export type TransferRow = {
  id: string;
  transfer_no: string;
  type: "KITCHEN" | "SUB_OUTLET";
  status: string;
  direction: "OUT" | "IN" | "KITCHEN";
  from_name: string;
  outlet_issue: boolean;
  to_name: string | null;
  occurred_on: string;
  note: string | null;
  rejection_reason: string | null;
  created_by_name: string;
  responded_by_name: string | null;
  receiver_id: string | null;
  receiver_name: string | null;
  return_status: "PENDING" | "CONFIRMED" | "DECLINED" | null;
  return_note: string | null;
  created_at: string;
  value: string;
  lines: { id: string; name: string; code: string; unit: string; qty: string; rejected: string }[];
};
