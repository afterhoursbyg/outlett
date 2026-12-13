import { Navigate, useParams } from "react-router";

export default function MenuIndex() {
  const { outletSlug } = useParams();
  return <Navigate replace to={`/outlet/${outletSlug}/menu/items`} />;
}
