import { Navigate } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";

export default function HomePage() {
  return <DashboardData<{ destination: string }> path="home">{({ destination }) => <Navigate replace to={destination} />}</DashboardData>;
}
