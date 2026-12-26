"use client";

import React from "react";
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import type { BillPrintMode, InvoiceSettings, Sale } from "@/lib/types";
import {
  buildUpiPaymentUri,
  formatAmountInWords,
  formatBillNumber,
  getDisplayPaymentMethod,
} from "@/lib/invoice-settings";

export type BillDocumentType = "Invoice" | "Estimate" | "Quotation";

interface BillTemplateProps {
  sale: Sale;
  settings: InvoiceSettings;
  documentType?: BillDocumentType;
  pageUrlForQr?: string;
  /** True when rendered inside the Admin Settings live preview card */
  isPreview?: boolean;
}

const EPSILON = 0.001;

function formatSaleDateTime(sale: Sale): { dateStr: string; timeStr: string } {
  try {
    const baseDate = sale.createdAt ? new Date(sale.createdAt) : new Date(sale.saleDate);
    if (Number.isNaN(baseDate.getTime())) {
      return { dateStr: sale.saleDate || "-", timeStr: "" };
    }
    return {
      dateStr: format(baseDate, "dd/MM/yyyy"),
      timeStr: format(baseDate, "hh:mm a"),
    };
  } catch {
    return { dateStr: sale.saleDate || "-", timeStr: "" };
  }
}

function getPaymentStatusLabel(status: Sale["paymentStatus"]): string {
  switch (status) {
    case "paid":
      return "PAID";
    case "partially_paid":
      return "PARTIAL";
    default:
      return "UNPAID";
  }
}

/**
 * Generates crisp, professional A4 portrait Wholesale Bill / Invoice HTML layout.
 * Used for both direct cross-platform printing (Windows / Android / iOS) and Admin live preview.
 */
export function WholesaleA4BillTemplate({
  sale,
  settings,
  documentType = "Invoice",
  pageUrlForQr,
  isPreview = false,
}: BillTemplateProps) {
  const accent = settings.invoicePrimaryColor || "#1e3a5f";
  const billNo = formatBillNumber(sale.id, settings.invoicePrefix);
  const { dateStr, timeStr } = formatSaleDateTime(sale);
  const itemsSubtotal = sale.items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const totalQty = sale.items.reduce((sum, item) => sum + (Number(item.quantitySold) || 0), 0);
  const paymentMethod = getDisplayPaymentMethod(sale);
  const upiUri = buildUpiPaymentUri(
    settings,
    sale.totalAmountDue > EPSILON ? sale.totalAmountDue : sale.totalAmount,
    billNo
  );
  const qrValue = settings.showUpiOnBill && upiUri ? upiUri : pageUrlForQr || "";
  const qrCaption =
    settings.showUpiOnBill && upiUri
      ? `Scan to Pay via UPI${sale.totalAmountDue > EPSILON ? ` (Rs. ${sale.totalAmountDue.toFixed(2)})` : ""}`
      : "Scan for Digital Bill";

  const hasBankDetails =
    settings.showBankDetails &&
    Boolean(
      settings.bankAccountNumber?.trim() ||
        settings.bankIfscCode?.trim() ||
        settings.bankAccountHolder?.trim() ||
        settings.bankName?.trim()
    );

  const statusColor =
    sale.paymentStatus === "paid"
      ? "#15803d"
      : sale.paymentStatus === "partially_paid"
      ? "#b45309"
      : "#b91c1c";

  const statusBg =
    sale.paymentStatus === "paid"
      ? "#dcfce7"
      : sale.paymentStatus === "partially_paid"
      ? "#fef3c7"
      : "#fee2e2";

  return (
    <div
      className={isPreview ? "rounded-md border shadow-sm overflow-hidden" : ""}
      style={{
        backgroundColor: "#ffffff",
        color: "#111827",
        fontFamily:
          'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        fontSize: isPreview ? "10px" : "11px",
        lineHeight: 1.4,
        width: "100%",
        boxSizing: "border-box",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {/* Top Accent Bar */}
      <div
        style={{
          height: isPreview ? "6px" : "8px",
          backgroundColor: accent,
          width: "100%",
        }}
      />

      <div style={{ padding: isPreview ? "14px 16px" : "16px 20px" }}>
        {/* Header Row */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "16px",
            paddingBottom: "12px",
            borderBottom: `2px solid ${accent}`,
          }}
        >
          {/* Left: Shop Identity */}
          <div style={{ flex: "1 1 60%" }}>
            <h1
              style={{
                margin: 0,
                fontSize: isPreview ? "17px" : "22px",
                fontWeight: 800,
                letterSpacing: "0.02em",
                color: accent,
                textTransform: "uppercase",
                lineHeight: 1.15,
              }}
            >
              {settings.shopName || "ROHAN VARIETY STORE"}
            </h1>
            {settings.shopTagline?.trim() && (
              <p
                style={{
                  margin: "2px 0 0 0",
                  fontSize: isPreview ? "9px" : "10.5px",
                  fontWeight: 600,
                  color: "#4b5563",
                }}
              >
                {settings.shopTagline}
              </p>
            )}
            {settings.shopAddress?.trim() && (
              <p
                style={{
                  margin: "4px 0 0 0",
                  fontSize: isPreview ? "9px" : "10px",
                  color: "#374151",
                  whiteSpace: "pre-line",
                }}
              >
                {settings.shopAddress}
              </p>
            )}
            <div
              style={{
                marginTop: "3px",
                display: "flex",
                flexWrap: "wrap",
                gap: "10px",
                fontSize: isPreview ? "9px" : "10px",
                color: "#374151",
              }}
            >
              {settings.shopContact?.trim() && (
                <span>
                  <strong>Contact:</strong> {settings.shopContact}
                </span>
              )}
              {settings.gstNumber?.trim() && (
                <span>
                  <strong>GSTIN:</strong> {settings.gstNumber}
                </span>
              )}
            </div>
          </div>

          {/* Right: Document Title & Meta */}
          <div style={{ textAlign: "right", flex: "0 0 auto" }}>
            <div
              style={{
                display: "inline-block",
                backgroundColor: accent,
                color: "#ffffff",
                padding: isPreview ? "4px 10px" : "5px 14px",
                borderRadius: "4px",
                fontWeight: 800,
                fontSize: isPreview ? "11px" : "13px",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              {documentType === "Invoice"
                ? sale.saleType === "retail"
                  ? "CASH MEMO / BILL"
                  : "WHOLESALE INVOICE"
                : documentType.toUpperCase()}
            </div>
            {settings.showBillType && (
              <div style={{ marginTop: "5px" }}>
                <span
                  style={{
                    display: "inline-block",
                    border: `1px solid ${accent}`,
                    color: accent,
                    fontSize: "9px",
                    fontWeight: 700,
                    padding: "1px 7px",
                    borderRadius: "9999px",
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                  }}
                >
                  {sale.saleType === "retail" ? "Retail Sale" : "Wholesale Sale"}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Bill To & Invoice Meta Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.2fr 1fr",
            gap: "12px",
            marginTop: "12px",
          }}
        >
          <div
            style={{
              border: "1px solid #d1d5db",
              borderRadius: "5px",
              padding: "8px 10px",
              backgroundColor: "#f9fafb",
            }}
          >
            <div
              style={{
                fontSize: "8.5px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: accent,
                marginBottom: "3px",
              }}
            >
              Bill To
            </div>
            <div style={{ fontWeight: 700, fontSize: isPreview ? "10.5px" : "12px", color: "#111827" }}>
              {sale.customerName?.trim() || "Walk-in Customer"}
            </div>
            {sale.customerPhone?.trim() && (
              <div style={{ fontSize: isPreview ? "9px" : "10px", color: "#374151", marginTop: "2px" }}>
                <strong>Phone:</strong> {sale.customerPhone}
              </div>
            )}
          </div>

          <div
            style={{
              border: "1px solid #d1d5db",
              borderRadius: "5px",
              padding: "8px 10px",
              backgroundColor: "#f9fafb",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: isPreview ? "9px" : "10px" }}>
              <tbody>
                <tr>
                  <td style={{ fontWeight: 700, color: "#4b5563", padding: "1px 0" }}>
                    {documentType} No:
                  </td>
                  <td style={{ textAlign: "right", fontWeight: 700, color: "#111827", fontFamily: "ui-monospace, monospace" }}>
                    {billNo}
                  </td>
                </tr>
                <tr>
                  <td style={{ fontWeight: 700, color: "#4b5563", padding: "1px 0" }}>Date & Time:</td>
                  <td style={{ textAlign: "right", color: "#111827" }}>
                    {dateStr}
                    {timeStr ? `, ${timeStr}` : ""}
                  </td>
                </tr>
                {settings.showPaymentDetails && documentType === "Invoice" && (
                  <tr>
                    <td style={{ fontWeight: 700, color: "#4b5563", padding: "1px 0" }}>Payment:</td>
                    <td style={{ textAlign: "right" }}>
                      <span style={{ color: "#111827", marginRight: "6px" }}>{paymentMethod}</span>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "0 5px",
                          borderRadius: "3px",
                          fontSize: "8.5px",
                          fontWeight: 700,
                          color: statusColor,
                          backgroundColor: statusBg,
                        }}
                      >
                        {getPaymentStatusLabel(sale.paymentStatus)}
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Items Table */}
        <div style={{ marginTop: "12px" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              border: `1px solid ${accent}`,
            }}
          >
            <thead>
              <tr style={{ backgroundColor: accent, color: "#ffffff" }}>
                {settings.showItemSerialNo && (
                  <th
                    style={{
                      padding: "6px 5px",
                      textAlign: "center",
                      fontSize: isPreview ? "8.5px" : "9.5px",
                      fontWeight: 700,
                      width: "28px",
                      borderRight: "1px solid rgba(255,255,255,0.2)",
                    }}
                  >
                    #
                  </th>
                )}
                <th
                  style={{
                    padding: "6px 8px",
                    textAlign: "left",
                    fontSize: isPreview ? "8.5px" : "9.5px",
                    fontWeight: 700,
                    borderRight: "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  Item Description
                </th>
                <th
                  style={{
                    padding: "6px 6px",
                    textAlign: "right",
                    fontSize: isPreview ? "8.5px" : "9.5px",
                    fontWeight: 700,
                    width: "52px",
                    borderRight: "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  Qty
                </th>
                <th
                  style={{
                    padding: "6px 6px",
                    textAlign: "center",
                    fontSize: isPreview ? "8.5px" : "9.5px",
                    fontWeight: 700,
                    width: "52px",
                    borderRight: "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  Unit
                </th>
                <th
                  style={{
                    padding: "6px 6px",
                    textAlign: "right",
                    fontSize: isPreview ? "8.5px" : "9.5px",
                    fontWeight: 700,
                    width: "70px",
                    borderRight: "1px solid rgba(255,255,255,0.2)",
                  }}
                >
                  Rate (Rs.)
                </th>
                <th
                  style={{
                    padding: "6px 8px",
                    textAlign: "right",
                    fontSize: isPreview ? "8.5px" : "9.5px",
                    fontWeight: 700,
                    width: "82px",
                  }}
                >
                  Amount (Rs.)
                </th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item, idx) => (
                <tr
                  key={`${item.productId || item.productNameSnapshot}-${idx}`}
                  style={{
                    backgroundColor: idx % 2 === 1 ? "#f8fafc" : "#ffffff",
                    borderBottom: "1px solid #e5e7eb",
                  }}
                >
                  {settings.showItemSerialNo && (
                    <td
                      style={{
                        padding: isPreview ? "4px" : "5px 5px",
                        textAlign: "center",
                        color: "#4b5563",
                        borderRight: "1px solid #e5e7eb",
                      }}
                    >
                      {idx + 1}
                    </td>
                  )}
                  <td
                    style={{
                      padding: isPreview ? "4px 6px" : "5px 8px",
                      fontWeight: 600,
                      color: "#111827",
                      borderRight: "1px solid #e5e7eb",
                    }}
                  >
                    {item.productNameSnapshot}
                  </td>
                  <td
                    style={{
                      padding: isPreview ? "4px 6px" : "5px 6px",
                      textAlign: "right",
                      borderRight: "1px solid #e5e7eb",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {Number.isInteger(item.quantitySold)
                      ? item.quantitySold
                      : item.quantitySold.toFixed(2)}
                  </td>
                  <td
                    style={{
                      padding: isPreview ? "4px 5px" : "5px 6px",
                      textAlign: "center",
                      textTransform: "uppercase",
                      fontSize: "8.5px",
                      color: "#374151",
                      borderRight: "1px solid #e5e7eb",
                    }}
                  >
                    {item.soldUnit}
                  </td>
                  <td
                    style={{
                      padding: isPreview ? "4px 6px" : "5px 6px",
                      textAlign: "right",
                      borderRight: "1px solid #e5e7eb",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {item.pricePerUnitSold.toFixed(2)}
                  </td>
                  <td
                    style={{
                      padding: isPreview ? "4px 6px" : "5px 8px",
                      textAlign: "right",
                      fontWeight: 600,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {item.total.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr
                style={{
                  backgroundColor: "#f3f4f6",
                  borderTop: `1.5px solid ${accent}`,
                  fontWeight: 700,
                  fontSize: isPreview ? "9px" : "10px",
                }}
              >
                <td
                  colSpan={settings.showItemSerialNo ? 2 : 1}
                  style={{ padding: "5px 8px", color: "#374151" }}
                >
                  Total Items: {sale.items.length}
                </td>
                <td style={{ padding: "5px 6px", textAlign: "right", color: "#111827" }}>
                  {Number.isInteger(totalQty) ? totalQty : totalQty.toFixed(2)}
                </td>
                <td colSpan={2} style={{ padding: "5px 6px", textAlign: "right", color: "#374151" }}>
                  Subtotal:
                </td>
                <td style={{ padding: "5px 8px", textAlign: "right", color: "#111827", fontVariantNumeric: "tabular-nums" }}>
                  Rs. {itemsSubtotal.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Bottom Grid: Left (Words + Bank + QR) | Right (Totals Box) */}
        <div
          className="bill-avoid-break"
          style={{
            display: "grid",
            gridTemplateColumns: "1.35fr 1fr",
            gap: "12px",
            marginTop: "12px",
            alignItems: "stretch",
          }}
        >
          {/* Left Info Column */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {settings.showAmountInWords && (
              <div
                style={{
                  border: "1px solid #d1d5db",
                  borderRadius: "5px",
                  padding: "6px 9px",
                  backgroundColor: "#f9fafb",
                }}
              >
                <div
                  style={{
                    fontSize: "8px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "#6b7280",
                  }}
                >
                  Amount in Words
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: isPreview ? "9px" : "10px",
                    color: "#111827",
                    marginTop: "1px",
                  }}
                >
                  {formatAmountInWords(sale.totalAmount)}
                </div>
              </div>
            )}

            {(hasBankDetails || (settings.showQrCode && qrValue)) && (
              <div
                style={{
                  border: "1px solid #d1d5db",
                  borderRadius: "5px",
                  padding: "8px 9px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <div style={{ flex: 1, fontSize: isPreview ? "8.5px" : "9.5px", color: "#374151" }}>
                  {hasBankDetails && (
                    <>
                      <div
                        style={{
                          fontWeight: 700,
                          color: accent,
                          fontSize: isPreview ? "8.5px" : "9.5px",
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          marginBottom: "2px",
                        }}
                      >
                        Bank Details
                      </div>
                      {settings.bankName?.trim() && (
                        <div>
                          <strong>Bank:</strong> {settings.bankName}
                        </div>
                      )}
                      {settings.bankAccountHolder?.trim() && (
                        <div>
                          <strong>A/C Name:</strong> {settings.bankAccountHolder}
                        </div>
                      )}
                      {settings.bankAccountNumber?.trim() && (
                        <div>
                          <strong>A/C No:</strong>{" "}
                          <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>
                            {settings.bankAccountNumber}
                          </span>
                        </div>
                      )}
                      {settings.bankIfscCode?.trim() && (
                        <div>
                          <strong>IFSC:</strong>{" "}
                          <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>
                            {settings.bankIfscCode}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                  {settings.showUpiOnBill && settings.upiId?.trim() && (
                    <div style={{ marginTop: hasBankDetails ? "3px" : 0 }}>
                      <strong>UPI ID:</strong>{" "}
                      <span style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700, color: accent }}>
                        {settings.upiId}
                      </span>
                    </div>
                  )}
                </div>

                {settings.showQrCode && qrValue && (
                  <div style={{ textAlign: "center", flex: "0 0 auto" }}>
                    <div
                      style={{
                        padding: "4px",
                        border: "1px solid #e5e7eb",
                        borderRadius: "4px",
                        backgroundColor: "#ffffff",
                        display: "inline-block",
                      }}
                    >
                      <QRCodeSVG value={qrValue} size={isPreview ? 50 : 62} level="M" />
                    </div>
                    <div style={{ fontSize: "7.5px", color: "#4b5563", marginTop: "2px", maxWidth: "74px" }}>
                      {qrCaption}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Totals Box */}
          <div
            style={{
              border: `1.5px solid ${accent}`,
              borderRadius: "5px",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "4px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: isPreview ? "9px" : "10px" }}>
                <span style={{ color: "#4b5563" }}>Items Subtotal</span>
                <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                  Rs. {itemsSubtotal.toFixed(2)}
                </span>
              </div>
              {sale.discountAmount !== undefined && sale.discountAmount > 0 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: isPreview ? "9px" : "10px",
                    color: "#15803d",
                  }}
                >
                  <span>Discount</span>
                  <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    - Rs. {sale.discountAmount.toFixed(2)}
                  </span>
                </div>
              )}
              {sale.packagingCharges !== undefined && sale.packagingCharges > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: isPreview ? "9px" : "10px" }}>
                  <span style={{ color: "#4b5563" }}>Packaging Charges</span>
                  <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    + Rs. {sale.packagingCharges.toFixed(2)}
                  </span>
                </div>
              )}
              {sale.transportCharges !== undefined && sale.transportCharges > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: isPreview ? "9px" : "10px" }}>
                  <span style={{ color: "#4b5563" }}>Transport Charges</span>
                  <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                    + Rs. {sale.transportCharges.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            <div>
              <div
                style={{
                  backgroundColor: accent,
                  color: "#ffffff",
                  padding: "7px 10px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontWeight: 800,
                  fontSize: isPreview ? "10.5px" : "12.5px",
                }}
              >
                <span>GRAND TOTAL</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>
                  Rs. {sale.totalAmount.toFixed(2)}
                </span>
              </div>

              {settings.showPaymentDetails && documentType === "Invoice" && (
                <div style={{ padding: "6px 10px", backgroundColor: "#f9fafb", display: "flex", flexDirection: "column", gap: "3px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: isPreview ? "9px" : "10px" }}>
                    <span style={{ color: "#4b5563", fontWeight: 600 }}>Amount Paid</span>
                    <span style={{ fontWeight: 700, color: "#15803d", fontVariantNumeric: "tabular-nums" }}>
                      Rs. {sale.totalPaidAmount.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: isPreview ? "9.5px" : "10.5px" }}>
                    <span style={{ color: "#111827", fontWeight: 700 }}>Balance Due</span>
                    <span
                      style={{
                        fontWeight: 800,
                        color: sale.totalAmountDue > EPSILON ? "#b91c1c" : "#15803d",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      Rs. {sale.totalAmountDue.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Notes */}
        {settings.showNotes && sale.notes?.trim() && (
          <div
            className="bill-avoid-break"
            style={{
              marginTop: "10px",
              padding: "6px 9px",
              borderLeft: `3px solid ${accent}`,
              backgroundColor: "#f9fafb",
              fontSize: isPreview ? "8.5px" : "9.5px",
              color: "#374151",
            }}
          >
            <strong>Notes:</strong> {sale.notes}
          </div>
        )}

        {/* Terms & Signatory */}
        {(settings.showTerms && settings.termsAndConditions.length > 0) || settings.showSignatory ? (
          <div
            className="bill-avoid-break"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: "16px",
              marginTop: isPreview ? "16px" : "24px",
              paddingTop: "10px",
              borderTop: "1px dashed #d1d5db",
            }}
          >
            <div style={{ flex: 1, fontSize: isPreview ? "8px" : "9px", color: "#4b5563" }}>
              {settings.showTerms && settings.termsAndConditions.length > 0 && (
                <>
                  <div style={{ fontWeight: 700, color: "#111827", marginBottom: "2px" }}>
                    Terms &amp; Conditions:
                  </div>
                  <ol style={{ margin: 0, paddingLeft: "14px" }}>
                    {settings.termsAndConditions.map((term, i) => (
                      <li key={i} style={{ marginBottom: "1px" }}>
                        {term}
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>

            {settings.showSignatory && (
              <div style={{ width: isPreview ? "130px" : "180px", textAlign: "center", flex: "0 0 auto" }}>
                <div style={{ height: isPreview ? "22px" : "34px" }} />
                <div style={{ borderTop: "1px solid #4b5563", paddingTop: "4px" }}>
                  <div style={{ fontSize: isPreview ? "8.5px" : "9.5px", fontWeight: 700, color: "#111827" }}>
                    For {settings.shopName || "ROHAN VARIETY STORE"}
                  </div>
                  <div style={{ fontSize: isPreview ? "7.5px" : "8.5px", color: "#6b7280" }}>
                    Authorized Signatory
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Footer */}
        <div
          style={{
            marginTop: "12px",
            paddingTop: "6px",
            borderTop: "1px solid #e5e7eb",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: isPreview ? "8px" : "8.5px",
            color: "#6b7280",
          }}
        >
          <span>
            {settings.showRecordedBy
              ? `Billed by: ${sale.recordedByName || sale.recordedByEmail || "N/A"}`
              : ""}
          </span>
          <span style={{ fontWeight: 600, color: "#374151" }}>
            {settings.footerNote || "Thank you for your business!"}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Crisp 203-DPI-ready 80mm Thermal Receipt layout (72mm max printable width inside 80mm roll).
 * Uses pure #000000 ink, pt-based typography, fixed table columns, and safe margins so
 * direct printing matches preview cleanly on Epson, TVS, Rugtek, Xprinter, Android & iOS.
 */
export function Thermal80mmReceiptTemplate({
  sale,
  settings,
  documentType = "Invoice",
  pageUrlForQr,
  isPreview = false,
}: BillTemplateProps) {
  const billNo = formatBillNumber(sale.id, settings.invoicePrefix);
  const { dateStr, timeStr } = formatSaleDateTime(sale);
  const itemsSubtotal = sale.items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const totalQty = sale.items.reduce((sum, item) => sum + (Number(item.quantitySold) || 0), 0);
  const paymentMethod = getDisplayPaymentMethod(sale);
  const upiUri = buildUpiPaymentUri(
    settings,
    sale.totalAmountDue > EPSILON ? sale.totalAmountDue : sale.totalAmount,
    billNo
  );
  const qrValue = settings.showUpiOnBill && upiUri ? upiUri : pageUrlForQr || "";

  const fmtQty = (qty: number) => (Number.isInteger(qty) ? String(qty) : qty.toFixed(2));

  return (
    <div
      className={isPreview ? "mx-auto rounded-md border border-neutral-300 shadow-sm bg-white" : "thermal-receipt-sheet"}
      style={{
        width: "100%",
        maxWidth: isPreview ? "288px" : "72mm",
        margin: "0 auto",
        padding: isPreview ? "12px 10px 18px 10px" : "2.5mm 2mm 12mm 2mm",
        backgroundColor: "#ffffff",
        color: "#000000",
        fontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif',
        fontSize: isPreview ? "11.5px" : "8.8pt",
        lineHeight: 1.32,
        boxSizing: "border-box",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      {/* Shop Header */}
      <div style={{ textAlign: "center", paddingBottom: "4px" }}>
        <div
          style={{
            fontSize: isPreview ? "17px" : "13.5pt",
            fontWeight: 900,
            letterSpacing: "0.02em",
            textTransform: "uppercase",
            lineHeight: 1.15,
            color: "#000000",
          }}
        >
          {settings.shopName || "ROHAN VARIETY STORE"}
        </div>
        {(settings.thermalHeaderNote?.trim() || settings.shopTagline?.trim()) && (
          <div style={{ fontSize: isPreview ? "10.5px" : "8pt", fontWeight: 700, marginTop: "2px", color: "#000000" }}>
            {settings.thermalHeaderNote?.trim() || settings.shopTagline}
          </div>
        )}
        {settings.shopAddress?.trim() && (
          <div
            style={{
              fontSize: isPreview ? "10.5px" : "8pt",
              fontWeight: 600,
              marginTop: "2px",
              whiteSpace: "pre-line",
              color: "#000000",
            }}
          >
            {settings.shopAddress}
          </div>
        )}
        {settings.shopContact?.trim() && (
          <div style={{ fontSize: isPreview ? "11px" : "8.5pt", marginTop: "2px", fontWeight: 700, color: "#000000" }}>
            Ph: {settings.shopContact}
          </div>
        )}
        {settings.gstNumber?.trim() && (
          <div style={{ fontSize: isPreview ? "10px" : "7.8pt", marginTop: "1px", fontWeight: 700, color: "#000000" }}>
            GSTIN: {settings.gstNumber}
          </div>
        )}
      </div>

      {/* Document Type Banner */}
      <div
        style={{
          borderTop: "1.5pt solid #000000",
          borderBottom: "1.5pt solid #000000",
          padding: "3px 0",
          textAlign: "center",
          fontWeight: 900,
          fontSize: isPreview ? "12px" : "9.5pt",
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          margin: "4px 0 5px 0",
          color: "#000000",
        }}
      >
        {documentType}
        {settings.showBillType ? ` - ${sale.saleType === "retail" ? "RETAIL BILL" : "WHOLESALE BILL"}` : ""}
      </div>

      {/* Bill Metadata (clean aligned rows that never wrap awkwardly) */}
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: isPreview ? "10.5px" : "8.2pt",
          marginBottom: "4px",
          color: "#000000",
        }}
      >
        <tbody>
          <tr>
            <td style={{ padding: "1px 0", fontWeight: 700, whiteSpace: "nowrap", width: "44px" }}>Bill No:</td>
            <td style={{ padding: "1px 0", fontWeight: 700, textAlign: "right", whiteSpace: "nowrap" }}>{billNo}</td>
          </tr>
          <tr>
            <td style={{ padding: "1px 0", fontWeight: 700, whiteSpace: "nowrap" }}>Date:</td>
            <td style={{ padding: "1px 0", fontWeight: 600, textAlign: "right", whiteSpace: "nowrap" }}>
              {dateStr} {timeStr}
            </td>
          </tr>
          {sale.customerName?.trim() && (
            <tr>
              <td style={{ padding: "1px 0", fontWeight: 700, verticalAlign: "top", whiteSpace: "nowrap" }}>Cust:</td>
              <td style={{ padding: "1px 0", fontWeight: 700, textAlign: "right", wordBreak: "break-word" }}>
                {sale.customerName}
              </td>
            </tr>
          )}
          {sale.customerPhone?.trim() && (
            <tr>
              <td style={{ padding: "1px 0", fontWeight: 700, whiteSpace: "nowrap" }}>Phone:</td>
              <td style={{ padding: "1px 0", fontWeight: 600, textAlign: "right", whiteSpace: "nowrap" }}>
                {sale.customerPhone}
              </td>
            </tr>
          )}
          {settings.showRecordedBy && (sale.recordedByName || sale.recordedByEmail) && (
            <tr>
              <td style={{ padding: "1px 0", fontWeight: 700, whiteSpace: "nowrap" }}>By:</td>
              <td style={{ padding: "1px 0", fontWeight: 600, textAlign: "right", wordBreak: "break-word" }}>
                {sale.recordedByName || sale.recordedByEmail}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Items Table (fixed widths so columns stay razor-straight on 80mm thermal paper) */}
      <div style={{ borderTop: "1pt solid #000000", borderBottom: "1pt solid #000000", padding: "3px 0" }}>
        <table
          style={{
            width: "100%",
            tableLayout: "fixed",
            borderCollapse: "collapse",
            fontSize: isPreview ? "10.5px" : "8.2pt",
            color: "#000000",
          }}
        >
          <thead>
            <tr style={{ borderBottom: "1pt solid #000000" }}>
              <th style={{ textAlign: "left", padding: "2px 2px 3px 0", fontWeight: 900, width: "45%" }}>
                Item
              </th>
              <th style={{ textAlign: "right", padding: "2px 2px 3px 0", fontWeight: 900, width: "14%" }}>
                Qty
              </th>
              <th style={{ textAlign: "right", padding: "2px 2px 3px 0", fontWeight: 900, width: "19%" }}>
                Rate
              </th>
              <th style={{ textAlign: "right", padding: "2px 0 3px 0", fontWeight: 900, width: "22%" }}>
                Amt
              </th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((item, idx) => (
              <tr
                key={`${item.productId || item.productNameSnapshot}-${idx}`}
                className="bill-avoid-break"
                style={{
                  borderBottom: idx === sale.items.length - 1 ? "none" : "0.75pt dotted #000000",
                }}
              >
                <td
                  style={{
                    padding: "3.5px 3px 3.5px 0",
                    verticalAlign: "top",
                    wordWrap: "break-word",
                    overflowWrap: "break-word",
                  }}
                >
                  <div style={{ fontWeight: 700, color: "#000000", lineHeight: 1.25 }}>
                    {settings.showItemSerialNo ? `${idx + 1}. ` : ""}
                    {item.productNameSnapshot}
                  </div>
                  <div style={{ fontSize: isPreview ? "9px" : "7.2pt", fontWeight: 600, color: "#000000" }}>
                    ({item.soldUnit})
                  </div>
                </td>
                <td
                  style={{
                    padding: "3.5px 2px 3.5px 0",
                    textAlign: "right",
                    verticalAlign: "top",
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}
                >
                  {fmtQty(item.quantitySold)}
                </td>
                <td
                  style={{
                    padding: "3.5px 2px 3.5px 0",
                    textAlign: "right",
                    verticalAlign: "top",
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.pricePerUnitSold.toFixed(2)}
                </td>
                <td
                  style={{
                    padding: "3.5px 0",
                    textAlign: "right",
                    verticalAlign: "top",
                    fontWeight: 800,
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.total.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Item count summary */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: isPreview ? "10px" : "8pt",
          fontWeight: 700,
          padding: "3px 0",
          borderBottom: "1pt dashed #000000",
          color: "#000000",
        }}
      >
        <span>Total Items: {sale.items.length}</span>
        <span>Total Qty: {fmtQty(totalQty)}</span>
      </div>

      {/* Totals Block */}
      <div className="bill-avoid-break" style={{ paddingTop: "4px", fontSize: isPreview ? "11px" : "8.8pt", color: "#000000" }}>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "1.5px 0", fontWeight: 600 }}>
          <span>Subtotal</span>
          <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>Rs. {itemsSubtotal.toFixed(2)}</span>
        </div>
        {sale.discountAmount !== undefined && sale.discountAmount > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "1.5px 0", fontWeight: 600 }}>
            <span>Discount</span>
            <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>-Rs. {sale.discountAmount.toFixed(2)}</span>
          </div>
        )}
        {sale.packagingCharges !== undefined && sale.packagingCharges > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "1.5px 0", fontWeight: 600 }}>
            <span>Packaging</span>
            <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>Rs. {sale.packagingCharges.toFixed(2)}</span>
          </div>
        )}
        {sale.transportCharges !== undefined && sale.transportCharges > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "1.5px 0", fontWeight: 600 }}>
            <span>Transport</span>
            <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>Rs. {sale.transportCharges.toFixed(2)}</span>
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontWeight: 900,
            fontSize: isPreview ? "14.5px" : "11.8pt",
            borderTop: "1.5pt solid #000000",
            borderBottom: "1.5pt solid #000000",
            padding: "4.5px 0",
            marginTop: "4px",
            color: "#000000",
          }}
        >
          <span>NET TOTAL</span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>Rs. {sale.totalAmount.toFixed(2)}</span>
        </div>

        {settings.showPaymentDetails && documentType === "Invoice" && (
          <div style={{ marginTop: "4px", fontSize: isPreview ? "10.5px" : "8.5pt" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "1px 0", fontWeight: 600 }}>
              <span>Paid ({paymentMethod})</span>
              <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                Rs. {sale.totalPaidAmount.toFixed(2)}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "1px 0", fontWeight: 900 }}>
              <span>Balance Due</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                Rs. {sale.totalAmountDue.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Optional Notes */}
      {settings.showNotes && sale.notes?.trim() && (
        <div
          className="bill-avoid-break"
          style={{
            marginTop: "6px",
            paddingTop: "4px",
            borderTop: "1pt dashed #000000",
            fontSize: isPreview ? "10px" : "8pt",
            fontWeight: 600,
            color: "#000000",
          }}
        >
          <strong>Note:</strong> {sale.notes}
        </div>
      )}

      {/* Optional QR Code (larger, pure black-on-white for reliable 203-DPI scanning) */}
      {settings.showQrCode && qrValue && (
        <div className="bill-avoid-break" style={{ textAlign: "center", marginTop: "8px" }}>
          <div style={{ display: "inline-block", padding: "4px", backgroundColor: "#ffffff" }}>
            <QRCodeSVG value={qrValue} size={isPreview ? 88 : 96} level="M" fgColor="#000000" bgColor="#ffffff" />
          </div>
          <div style={{ fontSize: isPreview ? "10px" : "7.8pt", marginTop: "2px", fontWeight: 700, color: "#000000" }}>
            {settings.showUpiOnBill && upiUri ? `UPI: ${settings.upiId}` : "Scan for digital bill"}
          </div>
        </div>
      )}

      {/* Footer */}
      <div
        className="bill-avoid-break"
        style={{
          marginTop: "8px",
          paddingTop: "5px",
          borderTop: "1pt dashed #000000",
          textAlign: "center",
          fontSize: isPreview ? "10.5px" : "8.2pt",
          color: "#000000",
        }}
      >
        <div style={{ fontWeight: 800 }}>
          {settings.footerNote || "Thank you for your business!"}
        </div>
        {settings.showTerms && settings.termsAndConditions.length > 0 && (
          <div style={{ fontSize: isPreview ? "9px" : "7.2pt", fontWeight: 600, marginTop: "3px", color: "#000000" }}>
            {settings.termsAndConditions[0]}
          </div>
        )}
        <div style={{ marginTop: "6px", letterSpacing: "0.25em", fontSize: isPreview ? "10px" : "8pt", fontWeight: 700 }}>
          * * *
        </div>
      </div>
    </div>
  );
}

const PAGE_STYLE_ELEMENT_ID = "bill-print-page-style";

/**
 * Sets the exact @page CSS rule and print classes on <html>,
 * then calls window.print() synchronously inside the user gesture so it works on
 * Windows (Chrome/Edge/Firefox), Android Chrome, and iOS Safari without downloading first.
 */
export function applyBillPrintMode(mode: BillPrintMode): () => void {
  if (typeof document === "undefined") return () => {};

  const html = document.documentElement;
  html.classList.remove("bill-printing-thermal80", "bill-printing-a4");
  html.classList.add("bill-printing-active", mode === "thermal80" ? "bill-printing-thermal80" : "bill-printing-a4");

  let styleEl = document.getElementById(PAGE_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = PAGE_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }

  if (mode === "thermal80") {
    styleEl.textContent = `@media print { @page { size: 80mm auto; margin: 0; } }`;
  } else {
    styleEl.textContent = `@media print { @page { size: A4 portrait; margin: 8mm; } }`;
  }

  return () => {
    html.classList.remove("bill-printing-active", "bill-printing-thermal80", "bill-printing-a4");
    const existing = document.getElementById(PAGE_STYLE_ELEMENT_ID);
    if (existing) existing.remove();
  };
}

/**
 * Triggers native OS print dialog synchronously inside a user gesture
 * (works on Windows Chrome/Edge/Firefox, Android Chrome, and iOS Safari).
 * Uses afterprint + print media query listeners so the bill never disappears
 * while the user is still choosing a printer.
 */
export function triggerDirectPrint(
  mode: BillPrintMode,
  renderMode: (active: BillPrintMode | null) => void
): void {
  if (typeof window === "undefined") return;

  renderMode(mode);
  const cleanupCss = applyBillPrintMode(mode);
  let cleanedUp = false;

  const mediaQuery = window.matchMedia ? window.matchMedia("print") : null;
  const finish = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    cleanupCss();
    renderMode(null);
    window.removeEventListener("afterprint", finish);
    if (mediaQuery && mediaQuery.removeEventListener) {
      mediaQuery.removeEventListener("change", onMediaChange);
    }
  };

  const onMediaChange = (e: MediaQueryListEvent) => {
    if (!e.matches) finish();
  };

  window.addEventListener("afterprint", finish);
  if (mediaQuery && mediaQuery.addEventListener) {
    mediaQuery.addEventListener("change", onMediaChange);
  }

  // Must remain synchronous within the click gesture for iOS Safari
  window.print();
}
