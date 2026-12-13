import { Navigate, useParams } from "react-router";

export default function InventoryPage() {
  const { outletSlug } = useParams();
  return <Navigate replace to={`/outlet/${outletSlug}#inventory`} />;
}
