import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CaptainApp } from "./captain-app";

createRoot(document.getElementById("root")!).render(
  <StrictMode><CaptainApp /></StrictMode>,
);
