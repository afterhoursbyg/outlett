import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OrderApp } from "@outlett/order-ui";

createRoot(document.getElementById("root")!).render(
  <StrictMode><OrderApp mode="captain" /></StrictMode>,
);
