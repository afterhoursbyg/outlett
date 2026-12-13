export type SaleRow = {
  id: string;
  sale_date: string;
  cash: string;
  upi: string;
  card: string;
  other: string;
  total: string;
  note: string | null;
  recorded_by: string;
  updated_by: string | null;
  pending: { id: string; cash: string; upi: string; card: string; other: string; total: string; note: string | null; requested_by: string; requested_at: string } | null;
};

export type SaleRequestRow = {
  id: string;
  sale_id: string;
  sub_outlet: string;
  sale_date: string;
  before: { cash: string; upi: string; card: string; other: string; total: string; note: string | null };
  after: { cash: string; upi: string; card: string; other: string; total: string; note: string | null };
  requested_by: string;
  requested_at: string;
};
