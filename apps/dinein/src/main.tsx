import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { NotFoundPage } from "@ui/not-found";
import { OfflineBanner } from "@ui/offline-banner";
import GuestMenuPage from "./guest-menu";
import "./globals.css";

const client = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <OfflineBanner />
      <BrowserRouter>
        <Routes>
          <Route path="dine-in/:tableId" element={<GuestMenuPage />} />
          <Route path="*" element={<NotFoundPage message="Scan the QR code on your table to open the menu." />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
