"use client";

import React, { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import type { BillPrintMode, InvoiceSettings, Sale } from "@/lib/types";
import {
  Thermal80mmReceiptTemplate,
  WholesaleA4BillTemplate,
  triggerDirectPrint,
} from "@/components/billing/bill-print-templates";
import { formatBillNumber } from "@/lib/invoice-settings";

interface PrintLastBillButtonProps {
  lastSale: Sale | null;
  settings: InvoiceSettings;
}

export function PrintLastBillButton({ lastSale, settings }: PrintLastBillButtonProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [activePrintMode, setActivePrintMode] = useState<BillPrintMode | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handlePrintLastBill = () => {
    if (!lastSale) return;
    const mode: BillPrintMode = settings.defaultPrintMode === "a4" ? "a4" : "thermal80";
    triggerDirectPrint(mode, (nextMode) => {
      flushSync(() => {
        setActivePrintMode(nextMode);
      });
    });
  };

  const billLabel = lastSale
    ? `Print last bill (${formatBillNumber(lastSale.id, settings.invoicePrefix)} • Rs. ${lastSale.totalAmount.toFixed(2)}${
        lastSale.customerName ? ` • ${lastSale.customerName}` : ""
      })`
    : "No bills recorded yet";

  const qrUrl =
    lastSale && typeof window !== "undefined"
      ? `${window.location.origin}/sales/${lastSale.id}`
      : "";

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={handlePrintLastBill}
        disabled={!lastSale}
        title={billLabel}
        className="h-8 gap-1.5 text-xs font-medium px-3 shrink-0"
      >
        <Printer className="h-3.5 w-3.5" />
        <span>Print Last Bill</span>
      </Button>

      {isMounted &&
        lastSale &&
        createPortal(
          <div id="bill-print-root">
            {activePrintMode === "thermal80" ? (
              <Thermal80mmReceiptTemplate
                sale={lastSale}
                settings={settings}
                documentType="Invoice"
                pageUrlForQr={qrUrl}
              />
            ) : activePrintMode === "a4" ? (
              <WholesaleA4BillTemplate
                sale={lastSale}
                settings={settings}
                documentType="Invoice"
                pageUrlForQr={qrUrl}
              />
            ) : null}
          </div>,
          document.body
        )}
    </>
  );
}
