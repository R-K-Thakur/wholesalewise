
"use client";

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription
} from "@/components/ui/dialog";
import { ArrowLeft, Printer, Eye, Loader2, Edit, PlusCircle, UserCircle, Pencil, FileText, RotateCcw, Receipt, Download, Settings2, MessageSquarePlus } from 'lucide-react';
import { getSaleByIdAction, updateSalePaymentStatusAction, recordAdditionalPaymentAction, type UpdateSaleStatusPayload, updateSaleCustomerNameAction } from '../actions';
import { getSaleReturnsForSaleAction } from '../returns/actions';
import { getInvoiceSettingsAction } from '@/app/(app)/admin/actions';
import { createAppAlertAction } from '@/app/(app)/dashboard/alerts-actions';
import type { Sale, PaymentTransaction, RecordAdditionalPaymentPayload, SaleReturn, InvoiceSettings, BillPrintMode } from '@/lib/types';
import { DEFAULT_INVOICE_SETTINGS, formatAmountInWords, formatBillNumber, hexToRgb, resolveInvoiceSettings } from '@/lib/invoice-settings';
import { WholesaleA4BillTemplate, Thermal80mmReceiptTemplate, triggerDirectPrint } from '@/components/billing/bill-print-templates';
import { APP_NAME } from '@/lib/constants';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useEffect, useState, useMemo, type FormEvent } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import { getSession, type SessionData } from '@/app/login/actions';
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { format } from 'date-fns';
import { QRCodeSVG } from 'qrcode.react';


interface jsPDFWithAutoTable extends jsPDF {
  autoTable: (options: any) => jsPDFWithAutoTable;
}

const EPSILON = 0.001; // For floating point comparisons

type DocumentType = 'Invoice' | 'Estimate' | 'Quotation';


interface ShopDetails {
  shopName?: string;
  shopAddress?: string;
  shopContact?: string;
  invoicePrimaryColor?: string;
}

interface PdfOptions {
  shopDetails?: ShopDetails;
  documentType?: DocumentType;
}

// Helper function to convert number to words (Indian numbering system)
function numberToWords(num: number): string {
    if (num === 0) return "Zero";

    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    
    const inWords = (n: number): string => {
        let str = "";
        if (n > 19) {
            str += b[Math.floor(n / 10)] + " " + a[n % 10];
        } else {
            str += a[n];
        }
        return str.trim();
    };

    let words = "";
    const crore = Math.floor(num / 10000000);
    num %= 10000000;
    if (crore > 0) {
        words += inWords(crore) + " Crore ";
    }

    const lakh = Math.floor(num / 100000);
    num %= 100000;
    if (lakh > 0) {
        words += inWords(lakh) + " Lakh ";
    }

    const thousand = Math.floor(num / 1000);
    num %= 1000;
    if (thousand > 0) {
        words += inWords(thousand) + " Thousand ";
    }
    
    const hundred = Math.floor(num / 100);
    num %= 100;
    if (hundred > 0) {
        words += inWords(hundred) + " Hundred ";
    }

    if (num > 0) {
        words += inWords(num);
    }
    
    return words.trim();
}


export default function SaleDetailPage() {
  const params = useParams();
  const router = useRouter();
  const saleId = params.id as string;
  const [sale, setSale] = useState<Sale | null | undefined>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<SessionData | null>(null);
  const { toast } = useToast();

  const [documentType, setDocumentType] = useState<DocumentType>('Invoice');
  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [selectedPrintFormat, setSelectedPrintFormat] = useState<BillPrintMode>('thermal80');
  const [activePrintMode, setActivePrintMode] = useState<BillPrintMode | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const [isProcessingA4Pdf, setIsProcessingA4Pdf] = useState(false);
  const [isA4PreviewModalOpen, setIsA4PreviewModalOpen] = useState(false);
  const [a4PreviewPdfUrl, setA4PreviewPdfUrl] = useState<string | null>(null);

  const [isProcessingThermalPdf, setIsProcessingThermalPdf] = useState(false);
  const [isThermalPreviewModalOpen, setIsThermalPreviewModalOpen] = useState(false);
  const [thermalPreviewPdfUrl, setThermalPreviewPdfUrl] = useState<string | null>(null);

  const [isProcessingA4Thermal, setIsProcessingA4Thermal] = useState(false);

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [isRecordPaymentDialogOpen, setIsRecordPaymentDialogOpen] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'online'>('cash');
  const [paymentNotes, setPaymentNotes] = useState<string>("");

  const [isEditCustomerNameDialogOpen, setIsEditCustomerNameDialogOpen] = useState(false);
  const [editingCustomerName, setEditingCustomerName] = useState("");
  const [isSubmittingCustomerName, setIsSubmittingCustomerName] = useState(false);

  const [isRequestEditDialogOpen, setIsRequestEditDialogOpen] = useState(false);
  const [editRequestReason, setEditRequestReason] = useState("");
  const [isSubmittingEditRequest, setIsSubmittingEditRequest] = useState(false);

  const [returnsHistory, setReturnsHistory] = useState<SaleReturn[]>([]);

  const [pageUrlForQr, setPageUrlForQr] = useState<string>("");
  const [backToSalesUrl, setBackToSalesUrl] = useState<string>("/sales");

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== "undefined") {
      setPageUrlForQr(window.location.href);
      const pageParam = parseInt(new URLSearchParams(window.location.search).get("page") || "1", 10);
      if (Number.isFinite(pageParam) && pageParam > 1) {
        setBackToSalesUrl(`/sales?page=${pageParam}`);
      }
    }
  }, [saleId]);


  const displayPaymentMethod = useMemo(() => {
    if (!sale) return 'N/A';
    const reversedHistory = [...(sale.paymentHistory || [])].reverse();
    const lastConcretePayment = reversedHistory.find(p => p.paymentMethod && p.paymentMethod !== 'manual_adjustment');

    if (lastConcretePayment?.paymentMethod) {
      return lastConcretePayment.paymentMethod.charAt(0).toUpperCase() + lastConcretePayment.paymentMethod.slice(1);
    }
    if (sale.paymentMethod) {
      return sale.paymentMethod.charAt(0).toUpperCase() + sale.paymentMethod.slice(1);
    }
    return 'N/A';
  }, [sale]);


  useEffect(() => {
    async function fetchData() {
      setIsLoading(true);
      setSale(null);
      if (saleId) {
        try {
          const [fetchedSale, currentSession, fetchedReturns, fetchedInvoiceSettings] = await Promise.all([
            getSaleByIdAction(saleId),
            getSession(),
            getSaleReturnsForSaleAction(saleId),
            getInvoiceSettingsAction(),
          ]);
          setSale(fetchedSale);
          setSession(currentSession);
          setReturnsHistory(fetchedReturns);
          const resolvedSettings = resolveInvoiceSettings(fetchedInvoiceSettings, currentSession);
          setInvoiceSettings(resolvedSettings);
          setSelectedPrintFormat(resolvedSettings.defaultPrintMode === 'a4' ? 'a4' : 'thermal80');
          if (fetchedSale) {
            setEditingCustomerName(fetchedSale.customerName || "");
            if (fetchedSale.totalAmountDue > EPSILON) {
              setPaymentAmount(fetchedSale.totalAmountDue.toFixed(2));
            } else {
              setPaymentAmount("");
            }
          }
        } catch (err) {
          console.error("Failed to fetch sale details or session:", err);
          setSale(undefined);
        }
      } else {
        setSale(undefined);
      }
      setIsLoading(false);
    }
    fetchData();
  }, [saleId]);

  const currentShopDetails = useMemo((): ShopDetails => {
    return {
      shopName: invoiceSettings.shopName || session?.shopName,
      shopAddress: invoiceSettings.shopAddress || session?.shopAddress,
      shopContact: invoiceSettings.shopContact || session?.shopContact,
      invoicePrimaryColor: invoiceSettings.invoicePrimaryColor || session?.invoicePrimaryColor,
    };
  }, [invoiceSettings, session]);

  const handleDirectPrint = (mode: BillPrintMode) => {
    triggerDirectPrint(mode, (nextMode) => {
      flushSync(() => {
        setActivePrintMode(nextMode);
      });
    });
  };

  const canEditCustomerName = useMemo(() => {
    if (!sale || !session) return false;
    if (session.role === 'owner') return true;
    if (session.role === 'staff') {
      return sale.customerNameInitiallyEmpty === true && (sale.staffMadeInitialEdit === false || sale.staffMadeInitialEdit === undefined);
    }
    return false;
  }, [sale, session]);


  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-lg text-muted-foreground mt-4">Loading sale details...</p>
      </div>
    );
  }

  if (sale === undefined) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <p className="text-xl text-muted-foreground">Sale not found.</p>
        <Button variant="outline" asChild className="mt-4">
          <Link href="/sales">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Sales
          </Link>
        </Button>
      </div>
    );
  }

  if (sale === null) {
     return (
      <div className="flex flex-col items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-lg text-muted-foreground mt-4">Initializing...</p>
      </div>
    );
  }

  const generateInvoicePDF = (outputType: 'save' | 'datauristring' = 'save', options?: PdfOptions): string | void => {
    if (!sale) return;
    if (outputType === 'datauristring') setIsProcessingA4Pdf(true);

    const cfg = invoiceSettings;
    const shopName = cfg.shopName || options?.shopDetails?.shopName || APP_NAME;
    const shopAddress = cfg.shopAddress || options?.shopDetails?.shopAddress;
    const shopContact = cfg.shopContact || options?.shopDetails?.shopContact;
    const accentHex = cfg.invoicePrimaryColor || options?.shopDetails?.invoicePrimaryColor || "#1e3a5f";
    const accentRgb = hexToRgb(accentHex);
    const docType = options?.documentType || 'Invoice';
    const billNo = formatBillNumber(sale.id, cfg.invoicePrefix);

    try {
      const doc = new jsPDF({ unit: "pt", format: "a4" }) as jsPDFWithAutoTable;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 24;
      const contentWidth = pageWidth - 2 * margin;
      const contentBottomLimit = pageHeight - 28;

      // Top accent stripe
      doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.rect(0, 0, pageWidth, 8, 'F');

      let currentY = margin + 10;

      // ---- HEADER ----
      doc.setFontSize(17);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.text(shopName.toUpperCase(), margin, currentY);

      // Right Document Badge
      const docBadgeText = docType === 'Invoice'
        ? (sale.saleType === 'retail' ? 'CASH MEMO / BILL' : 'WHOLESALE INVOICE')
        : docType.toUpperCase();
      doc.setFontSize(10);
      const badgeW = doc.getTextWidth(docBadgeText) + 22;
      doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.roundedRect(pageWidth - margin - badgeW, currentY - 13, badgeW, 20, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.text(docBadgeText, pageWidth - margin - badgeW / 2, currentY, { align: 'center' });

      if (cfg.showBillType) {
        doc.setFontSize(7.5);
        doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
        doc.text(sale.saleType === 'retail' ? 'RETAIL SALE' : 'WHOLESALE SALE', pageWidth - margin, currentY + 18, { align: 'right' });
      }

      doc.setTextColor(60, 60, 60);
      currentY += 13;

      if (cfg.shopTagline && cfg.shopTagline.trim() !== '') {
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text(cfg.shopTagline, margin, currentY);
        currentY += 11;
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      if (shopAddress) {
        const addressLines = doc.splitTextToSize(shopAddress, contentWidth * 0.62);
        doc.text(addressLines, margin, currentY);
        currentY += (addressLines.length * 10) + 1;
      }

      const contactParts: string[] = [];
      if (shopContact) contactParts.push(`Contact: ${shopContact}`);
      if (cfg.gstNumber && cfg.gstNumber.trim() !== '') contactParts.push(`GSTIN: ${cfg.gstNumber}`);
      if (contactParts.length > 0) {
        doc.text(contactParts.join('   |   '), margin, currentY);
        currentY += 11;
      }

      currentY = Math.max(currentY + 4, 84);
      doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.setLineWidth(1.5);
      doc.line(margin, currentY, pageWidth - margin, currentY);
      currentY += 12;

      // ---- BILLING & INVOICE DETAILS BOXES ----
      const boxGap = 12;
      const leftBoxW = contentWidth * 0.54;
      const rightBoxW = contentWidth - leftBoxW - boxGap;
      const boxH = 48;

      doc.setFillColor(249, 250, 251);
      doc.setDrawColor(209, 213, 219);
      doc.setLineWidth(0.6);
      doc.roundedRect(margin, currentY, leftBoxW, boxH, 4, 4, 'FD');
      doc.roundedRect(margin + leftBoxW + boxGap, currentY, rightBoxW, boxH, 4, 4, 'FD');

      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.text("BILL TO", margin + 9, currentY + 13);

      doc.setFontSize(9.5);
      doc.setTextColor(17, 24, 39);
      doc.text(sale.customerName?.trim() || "Walk-in Customer", margin + 9, currentY + 26, { maxWidth: leftBoxW - 18 });
      if (sale.customerPhone?.trim()) {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(55, 65, 81);
        doc.text(`Phone: ${sale.customerPhone}`, margin + 9, currentY + 38);
      }

      const rightX = margin + leftBoxW + boxGap + 9;
      const rightValX = margin + contentWidth - 9;
      const invoiceDateTime = sale.createdAt ? new Date(sale.createdAt) : new Date(sale.saleDate);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(75, 85, 99);
      doc.text(`${docType} No:`, rightX, currentY + 15);
      doc.setTextColor(17, 24, 39);
      doc.text(billNo, rightValX, currentY + 15, { align: 'right' });

      doc.setTextColor(75, 85, 99);
      doc.text("Date & Time:", rightX, currentY + 28);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(17, 24, 39);
      doc.text(format(invoiceDateTime, "dd/MM/yyyy, hh:mm a"), rightValX, currentY + 28, { align: 'right' });

      if (cfg.showPaymentDetails && docType === 'Invoice') {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(75, 85, 99);
        doc.text("Payment / Status:", rightX, currentY + 41);
        doc.setTextColor(sale.paymentStatus === 'paid' ? 21 : (sale.paymentStatus === 'partially_paid' ? 180 : 185), sale.paymentStatus === 'paid' ? 128 : (sale.paymentStatus === 'partially_paid' ? 83 : 28), sale.paymentStatus === 'paid' ? 61 : (sale.paymentStatus === 'partially_paid' ? 9 : 28));
        doc.text(`${displayPaymentMethod} • ${sale.paymentStatus.replace('_', ' ').toUpperCase()}`, rightValX, currentY + 41, { align: 'right' });
      }

      currentY += boxH + 12;

      // ---- ITEMS TABLE ----
      const showSr = cfg.showItemSerialNo;
      const tableColumns = showSr
        ? ["#", "Item Description", "Qty", "Unit", "Rate (Rs.)", "Amount (Rs.)"]
        : ["Item Description", "Qty", "Unit", "Rate (Rs.)", "Amount (Rs.)"];

      const tableRows: (string | number)[][] = sale.items.map((item, index) => {
        const qtyLabel = Number.isInteger(item.quantitySold) ? item.quantitySold : item.quantitySold.toFixed(2);
        return showSr
          ? [index + 1, item.productNameSnapshot, qtyLabel, item.soldUnit.toUpperCase(), item.pricePerUnitSold.toFixed(2), item.total.toFixed(2)]
          : [item.productNameSnapshot, qtyLabel, item.soldUnit.toUpperCase(), item.pricePerUnitSold.toFixed(2), item.total.toFixed(2)];
      });

      const addNewPageIfNeeded = (estimatedHeightOfNextBlock: number) => {
        if (currentY + estimatedHeightOfNextBlock > contentBottomLimit) {
          doc.addPage();
          currentY = margin;
        }
      };

      const colStyles: Record<number, any> = showSr
        ? {
            0: { halign: 'center', cellWidth: 26 },
            1: { halign: 'left', cellWidth: 'auto', fontStyle: 'bold' },
            2: { halign: 'right', cellWidth: 44 },
            3: { halign: 'center', cellWidth: 44 },
            4: { halign: 'right', cellWidth: 66 },
            5: { halign: 'right', cellWidth: 78, fontStyle: 'bold' },
          }
        : {
            0: { halign: 'left', cellWidth: 'auto', fontStyle: 'bold' },
            1: { halign: 'right', cellWidth: 48 },
            2: { halign: 'center', cellWidth: 48 },
            3: { halign: 'right', cellWidth: 70 },
            4: { halign: 'right', cellWidth: 82, fontStyle: 'bold' },
          };

      const itemsSubtotal = sale.items.reduce((sum, item) => sum + item.total, 0);
      const totalQty = sale.items.reduce((sum, item) => sum + item.quantitySold, 0);
      const totalQtyLabel = Number.isInteger(totalQty) ? totalQty : totalQty.toFixed(2);

      autoTable(doc, {
        head: [tableColumns],
        body: tableRows,
        foot: [
          showSr
            ? ['', `Total Items: ${sale.items.length}`, totalQtyLabel, '', 'Subtotal:', `Rs. ${itemsSubtotal.toFixed(2)}`]
            : [`Total Items: ${sale.items.length}`, totalQtyLabel, '', 'Subtotal:', `Rs. ${itemsSubtotal.toFixed(2)}`],
        ],
        startY: currentY,
        theme: 'striped',
        styles: {
          fontSize: 8.5,
          cellPadding: { top: 4, right: 5, bottom: 4, left: 5 },
          valign: 'middle',
          overflow: 'linebreak',
          lineWidth: 0.3,
          lineColor: [215, 220, 226],
          textColor: [17, 24, 39],
        },
        headStyles: {
          fillColor: accentRgb,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 8,
        },
        footStyles: {
          fillColor: [243, 244, 246],
          textColor: [17, 24, 39],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        columnStyles: colStyles,
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: margin, right: margin },
        tableLineColor: accentRgb,
        tableLineWidth: 0.6,
        didDrawPage: (data) => {
          if (data.pageNumber > 1) currentY = margin;
        },
      });

      currentY = (doc as any).lastAutoTable.finalY + 14;
      addNewPageIfNeeded(135);

      // --- TOTALS & BANK/WORDS ---
      const summaryStartY = currentY;
      const leftSummaryW = contentWidth * 0.56;
      const rightSummaryW = contentWidth - leftSummaryW - 14;
      const rightSummaryX = margin + leftSummaryW + 14;

      let leftY = summaryStartY;
      if (cfg.showAmountInWords) {
        const wordsLines = doc.splitTextToSize(formatAmountInWords(sale.totalAmount), leftSummaryW - 14);
        const wordsBoxH = Math.max(30, wordsLines.length * 10 + 18);
        doc.setFillColor(249, 250, 251);
        doc.setDrawColor(209, 213, 219);
        doc.roundedRect(margin, leftY, leftSummaryW, wordsBoxH, 4, 4, 'FD');
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(107, 114, 128);
        doc.text("AMOUNT IN WORDS", margin + 8, leftY + 10);
        doc.setFontSize(8.5);
        doc.setTextColor(17, 24, 39);
        doc.text(wordsLines, margin + 8, leftY + 21);
        leftY += wordsBoxH + 8;
      }

      const bankLines: string[] = [];
      if (cfg.showBankDetails) {
        if (cfg.bankName?.trim()) bankLines.push(`Bank: ${cfg.bankName}`);
        if (cfg.bankAccountHolder?.trim()) bankLines.push(`A/C Name: ${cfg.bankAccountHolder}`);
        if (cfg.bankAccountNumber?.trim()) bankLines.push(`A/C No: ${cfg.bankAccountNumber}`);
        if (cfg.bankIfscCode?.trim()) bankLines.push(`IFSC: ${cfg.bankIfscCode}`);
      }
      if (cfg.showUpiOnBill && cfg.upiId?.trim()) {
        bankLines.push(`UPI ID: ${cfg.upiId}`);
      }

      if (bankLines.length > 0) {
        const bankBoxH = bankLines.length * 10.5 + 20;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(209, 213, 219);
        doc.roundedRect(margin, leftY, leftSummaryW, bankBoxH, 4, 4, 'FD');
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
        doc.text("BANK / PAYMENT DETAILS", margin + 8, leftY + 12);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(55, 65, 81);
        doc.setFontSize(8);
        let bLineY = leftY + 23;
        bankLines.forEach((line) => {
          doc.text(line, margin + 8, bLineY, { maxWidth: leftSummaryW - 16 });
          bLineY += 10.5;
        });
        leftY += bankBoxH + 8;
      }

      // Right Totals Table
      const totalsBody: any[] = [['Items Subtotal:', `Rs. ${itemsSubtotal.toFixed(2)}`]];
      if (sale.discountAmount && sale.discountAmount > 0) {
        totalsBody.push(['Discount:', `- Rs. ${sale.discountAmount.toFixed(2)}`]);
      }
      if (sale.packagingCharges && sale.packagingCharges > 0) {
        totalsBody.push(['Packaging Charges:', `+ Rs. ${sale.packagingCharges.toFixed(2)}`]);
      }
      if (sale.transportCharges && sale.transportCharges > 0) {
        totalsBody.push(['Transport Charges:', `+ Rs. ${sale.transportCharges.toFixed(2)}`]);
      }
      totalsBody.push([
        { content: 'GRAND TOTAL:', styles: { fontStyle: 'bold', fontSize: 10, fillColor: accentRgb, textColor: [255, 255, 255] } },
        { content: `Rs. ${sale.totalAmount.toFixed(2)}`, styles: { fontStyle: 'bold', fontSize: 10, fillColor: accentRgb, textColor: [255, 255, 255], halign: 'right' } },
      ]);
      if (cfg.showPaymentDetails && docType === 'Invoice') {
        totalsBody.push([
          { content: 'Amount Paid:', styles: { fontStyle: 'bold', textColor: [21, 128, 61] } },
          { content: `Rs. ${sale.totalPaidAmount.toFixed(2)}`, styles: { fontStyle: 'bold', textColor: [21, 128, 61], halign: 'right' } },
        ]);
        const dueColor: [number, number, number] = sale.totalAmountDue > EPSILON ? [185, 28, 28] : [21, 128, 61];
        totalsBody.push([
          { content: 'Balance Due:', styles: { fontStyle: 'bold', textColor: dueColor, fontSize: 9 } },
          { content: `Rs. ${sale.totalAmountDue.toFixed(2)}`, styles: { fontStyle: 'bold', textColor: dueColor, fontSize: 9, halign: 'right' } },
        ]);
      }

      autoTable(doc, {
        startY: summaryStartY,
        body: totalsBody,
        theme: 'grid',
        styles: {
          fontSize: 8.5,
          cellPadding: { top: 4, right: 7, bottom: 4, left: 7 },
          lineColor: [209, 213, 219],
          lineWidth: 0.4,
        },
        columnStyles: {
          0: { cellWidth: rightSummaryW * 0.54, halign: 'left', fontStyle: 'bold', textColor: [55, 65, 81] },
          1: { cellWidth: rightSummaryW * 0.46, halign: 'right', textColor: [17, 24, 39] },
        },
        margin: { left: rightSummaryX, right: margin },
        tableLineColor: accentRgb,
        tableLineWidth: 0.8,
      });

      const rightY = (doc as any).lastAutoTable.finalY + 8;
      currentY = Math.max(leftY, rightY) + 6;

      // Notes
      if (cfg.showNotes && sale.notes?.trim()) {
        const noteLines = doc.splitTextToSize(`Notes: ${sale.notes}`, contentWidth - 16);
        addNewPageIfNeeded(noteLines.length * 10 + 16);
        doc.setFillColor(249, 250, 251);
        doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
        doc.rect(margin, currentY, 3, noteLines.length * 10 + 8, 'F');
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(55, 65, 81);
        doc.text(noteLines, margin + 8, currentY + 10);
        currentY += noteLines.length * 10 + 14;
      }

      // ---- Terms & Signature ----
      const terms = cfg.showTerms ? cfg.termsAndConditions : [];
      const estTermsHeight = terms.length > 0 ? (terms.length * 9) + 14 : 0;
      const finalBlockHeight = Math.max(estTermsHeight, cfg.showSignatory ? 45 : 0) + 14;
      addNewPageIfNeeded(finalBlockHeight);

      doc.setDrawColor(209, 213, 219);
      doc.setLineWidth(0.6);
      doc.line(margin, currentY, pageWidth - margin, currentY);
      currentY += 12;

      const footerStartY = currentY;
      if (terms.length > 0) {
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(17, 24, 39);
        doc.text("Terms & Conditions:", margin, currentY);
        currentY += 10;
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(75, 85, 99);
        terms.forEach((term, idx) => {
          doc.text(`${idx + 1}. ${term}`, margin, currentY, { maxWidth: contentWidth * 0.58 });
          currentY += 9.5;
        });
      }

      if (cfg.showSignatory) {
        const finalSigLineY = footerStartY + 30;
        const sigBlockX = contentWidth * 0.65 + margin;
        doc.setDrawColor(75, 85, 99);
        doc.setLineWidth(0.7);
        doc.line(sigBlockX, finalSigLineY, pageWidth - margin, finalSigLineY);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(17, 24, 39);
        doc.text("For " + shopName.toUpperCase(), sigBlockX + ((pageWidth - margin - sigBlockX) / 2), finalSigLineY + 11, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(107, 114, 128);
        doc.setFontSize(7.5);
        doc.text("Authorized Signatory", sigBlockX + ((pageWidth - margin - sigBlockX) / 2), finalSigLineY + 21, { align: 'center' });
      }

      // ---- Page Footer ----
      const pageCount = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(7.5);
        doc.setTextColor(107, 114, 128);
        doc.text(`Page ${i} of ${pageCount}`, pageWidth / 2, pageHeight - 12, { align: 'center' });
        if (i === pageCount) {
          if (cfg.showRecordedBy) {
            doc.text(`Billed by: ${sale.recordedByName || sale.recordedByEmail || "N/A"}`, margin, pageHeight - 12);
          }
          if (cfg.footerNote?.trim()) {
            doc.text(cfg.footerNote, pageWidth - margin, pageHeight - 12, { align: 'right' });
          }
        }
      }

      if (outputType === 'datauristring') {
        const dataUri = doc.output('datauristring');
        setIsProcessingA4Pdf(false);
        return dataUri;
      } else {
        doc.save(`${docType}-${billNo}.pdf`);
        setIsProcessingA4Pdf(false);
      }
    } catch (error) {
      console.error("Error generating A4 PDF:", error);
      toast({ title: "Error Generating PDF", description: "Could not generate A4 invoice.", variant: "destructive" });
      setIsProcessingA4Pdf(false);
    }
  };

  const generateThermalReceiptPDF = (outputType: 'save' | 'datauristring' = 'save', options?: PdfOptions): string | void => {
    if (!sale) return;
    if (outputType === 'datauristring') setIsProcessingThermalPdf(true);

    const cfg = invoiceSettings;
    const shopName = cfg.shopName || options?.shopDetails?.shopName || APP_NAME;
    const shopAddress = cfg.shopAddress || options?.shopDetails?.shopAddress;
    const shopContact = cfg.shopContact || options?.shopDetails?.shopContact;
    const billNo = formatBillNumber(sale.id, cfg.invoicePrefix);
    const docType = options?.documentType || documentType || 'Invoice';

    try {
      const thermalWidthMm = 80;
      const thermalWidthPt = thermalWidthMm * (72 / 25.4);
      const initialPageHeightPt = 800;

      const doc = new jsPDF({
        unit: 'pt',
        format: [thermalWidthPt, initialPageHeightPt],
      }) as jsPDFWithAutoTable;

      const marginPt = 8;
      const contentWidthPt = thermalWidthPt - 2 * marginPt;
      let currentY = marginPt + 6;

      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(shopName.toUpperCase(), thermalWidthPt / 2, currentY, { align: 'center', maxWidth: contentWidthPt });
      currentY += doc.getTextDimensions(shopName.toUpperCase(), { fontSize: 11, maxWidth: contentWidthPt }).h + 2;

      const headerNote = cfg.thermalHeaderNote?.trim() || cfg.shopTagline?.trim();
      if (headerNote) {
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        const noteLines = doc.splitTextToSize(headerNote, contentWidthPt);
        doc.text(noteLines, thermalWidthPt / 2, currentY, { align: 'center' });
        currentY += (noteLines.length * 8.5) + 1;
      }

      if (shopAddress && shopAddress.trim() !== "") {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        const addressLines = doc.splitTextToSize(shopAddress, contentWidthPt);
        doc.text(addressLines, thermalWidthPt / 2, currentY, { align: 'center' });
        currentY += (addressLines.length * 8) + 2;
      }

      if (shopContact && shopContact.trim() !== "") {
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Ph: ${shopContact}`, thermalWidthPt / 2, currentY, { align: 'center', maxWidth: contentWidthPt });
        currentY += 9;
      }

      if (cfg.gstNumber && cfg.gstNumber.trim() !== "") {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`GSTIN: ${cfg.gstNumber}`, thermalWidthPt / 2, currentY, { align: 'center' });
        currentY += 9;
      }

      const dashedLine = '-'.repeat(Math.floor(contentWidthPt / (doc.getStringUnitWidth('-') * 8 * 0.9)));
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(dashedLine, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 9;

      doc.setFont('helvetica', 'bold');
      const bannerText = cfg.showBillType
        ? `${docType.toUpperCase()} - ${sale.saleType === 'retail' ? 'RETAIL' : 'WHOLESALE'}`
        : docType.toUpperCase();
      doc.text(bannerText, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 9;
      doc.setFont('helvetica', 'normal');
      doc.text(dashedLine, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 10;

      doc.setFontSize(7.5);
      doc.text(`Bill: ${billNo}`, marginPt, currentY);
      const saleDateObj = sale.createdAt ? new Date(sale.createdAt) : new Date(sale.saleDate);
      doc.text(format(saleDateObj, "dd/MM/yy hh:mm a"), thermalWidthPt - marginPt, currentY, { align: 'right' });
      currentY += 10;

      if (sale.customerName?.trim()) {
        doc.text(`Cust: ${sale.customerName}`, marginPt, currentY, { maxWidth: contentWidthPt });
        currentY += doc.getTextDimensions(`Cust: ${sale.customerName}`, { fontSize: 7.5, maxWidth: contentWidthPt }).h + 2;
      }
      if (sale.customerPhone?.trim()) {
        doc.text(`Phone: ${sale.customerPhone}`, marginPt, currentY);
        currentY += 9;
      }
      if (cfg.showRecordedBy && (sale.recordedByName || sale.recordedByEmail)) {
        doc.text(`By: ${sale.recordedByName || sale.recordedByEmail}`, marginPt, currentY, { maxWidth: contentWidthPt });
        currentY += 9;
      }

      doc.text(dashedLine, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 7;

      const tableRows: (string | number)[][] = sale.items.map((item, index) => [
        cfg.showItemSerialNo ? `${index + 1}. ${item.productNameSnapshot}` : item.productNameSnapshot,
        Number.isInteger(item.quantitySold) ? item.quantitySold : item.quantitySold.toFixed(2),
        item.pricePerUnitSold.toFixed(2),
        item.total.toFixed(2),
      ]);

      autoTable(doc, {
        head: [['Item', 'Qty', 'Rate', 'Amt']],
        body: tableRows,
        startY: currentY,
        theme: 'plain',
        styles: { fontSize: 7, cellPadding: { top: 1.5, right: 1, bottom: 1.5, left: 1 }, overflow: 'linebreak' },
        headStyles: { fontSize: 7.5, fontStyle: 'bold', fillColor: [255, 255, 255], textColor: [0, 0, 0], lineWidth: 0.4, lineColor: [0, 0, 0] },
        columnStyles: {
          0: { cellWidth: contentWidthPt * 0.44, fontStyle: 'bold' },
          1: { cellWidth: contentWidthPt * 0.14, halign: 'right' },
          2: { cellWidth: contentWidthPt * 0.20, halign: 'right' },
          3: { cellWidth: contentWidthPt * 0.22, halign: 'right', fontStyle: 'bold' },
        },
        margin: { left: marginPt, right: marginPt },
        tableWidth: 'auto',
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;

      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(dashedLine, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 10;

      const itemsSubtotal = sale.items.reduce((sum, item) => sum + item.total, 0);
      doc.text('Subtotal:', marginPt, currentY);
      doc.text(`Rs. ${itemsSubtotal.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
      currentY += 10;

      if (sale.discountAmount && sale.discountAmount > 0) {
        doc.text('Discount:', marginPt, currentY);
        doc.text(`-Rs. ${sale.discountAmount.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
        currentY += 10;
      }
      if (sale.packagingCharges && sale.packagingCharges > 0) {
        doc.text('Packaging:', marginPt, currentY);
        doc.text(`Rs. ${sale.packagingCharges.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
        currentY += 10;
      }
      if (sale.transportCharges && sale.transportCharges > 0) {
        doc.text('Transport:', marginPt, currentY);
        doc.text(`Rs. ${sale.transportCharges.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
        currentY += 10;
      }

      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('TOTAL:', marginPt, currentY + 2);
      doc.text(`Rs. ${sale.totalAmount.toFixed(2)}`, thermalWidthPt - marginPt, currentY + 2, { align: 'right' });
      currentY += 14;

      if (cfg.showPaymentDetails && docType === 'Invoice') {
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.text(`Paid (${displayPaymentMethod}):`, marginPt, currentY);
        doc.text(`Rs. ${sale.totalPaidAmount.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
        currentY += 10;

        doc.setFont('helvetica', 'bold');
        doc.text('Due Balance:', marginPt, currentY);
        doc.text(`Rs. ${sale.totalAmountDue.toFixed(2)}`, thermalWidthPt - marginPt, currentY, { align: 'right' });
        currentY += 11;
      }

      if (cfg.showNotes && sale.notes && sale.notes.trim() !== "") {
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        const splitNotes = doc.splitTextToSize(`Note: ${sale.notes}`, contentWidthPt);
        doc.text(splitNotes, marginPt, currentY);
        currentY += (splitNotes.length * 8.5) + 4;
      }

      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(dashedLine, thermalWidthPt / 2, currentY, { align: 'center' });
      currentY += 10;
      doc.setFont('helvetica', 'bold');
      doc.text(cfg.footerNote || "Thank you for your business!", thermalWidthPt / 2, currentY, { align: 'center', maxWidth: contentWidthPt });
      currentY += 12;
      doc.text("* * *", thermalWidthPt / 2, currentY, { align: 'center' });

      if (outputType === 'datauristring') {
        const dataUri = doc.output('datauristring');
        setIsProcessingThermalPdf(false);
        return dataUri;
      } else {
        doc.save(`thermal-80mm-${billNo}.pdf`);
        setIsProcessingThermalPdf(false);
      }
    } catch (error) {
      console.error("Error generating thermal PDF:", error);
      toast({ title: "Error Generating PDF", description: "Could not generate thermal receipt.", variant: "destructive" });
      setIsProcessingThermalPdf(false);
    }
  };

  const generateA4MultiReceiptPDF = (options?: PdfOptions) => {
    if (!sale) return;
    setIsProcessingA4Thermal(true);
    
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' }) as jsPDFWithAutoTable;
    const pageA4Width = doc.internal.pageSize.getWidth();
    const pageA4Height = doc.internal.pageSize.getHeight();
    const a4Margin = 30;
    
    const columnWidth = pageA4Width / 3;
    const columnMargin = 15;
    const contentWidth = columnWidth - (columnMargin * 2);
    
    const drawHeader = (colIndex: number, isContinuation: boolean) => {
        let tempY = a4Margin;
        const startX = (colIndex * columnWidth) + columnMargin;
        
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        const shopNameText = (options?.shopDetails?.shopName || APP_NAME) + (isContinuation ? " (cont.)" : "");
        const shopNameLines = doc.splitTextToSize(shopNameText, contentWidth);
        doc.text(shopNameLines, startX + contentWidth / 2, tempY, { align: 'center' });
        tempY += (shopNameLines.length * 12) + 2;
        
        if (options?.shopDetails?.shopAddress) {
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            const addressLines = doc.splitTextToSize(options.shopDetails.shopAddress, contentWidth);
            doc.text(addressLines, startX + contentWidth / 2, tempY, { align: 'center' });
            tempY += (addressLines.length * 8) + 2;
        }
        if (options?.shopDetails?.shopContact) {
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            doc.text(options.shopDetails.shopContact, startX + contentWidth / 2, tempY, { align: 'center', maxWidth: contentWidth });
            tempY += 10;
        }
        
        tempY += 5;
        doc.setLineDashPattern([2, 2], 0);
        doc.line(startX, tempY, startX + contentWidth, tempY);
        doc.setLineDashPattern([], 0);
        tempY += 12;

        if (!isContinuation) {
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            const saleDate = sale.createdAt ? new Date(sale.createdAt) : new Date(sale.saleDate);
            doc.text(`ID: ${sale.id}`, startX, tempY);
            tempY += 10;
            doc.text(`Date: ${format(saleDate, "dd/MM/yyyy hh:mm a")}`, startX, tempY);
            tempY += 10;
            if (sale.customerName) {
                doc.text(`Cust: ${sale.customerName}`, startX, tempY, { maxWidth: contentWidth });
                tempY += 10;
            }
            doc.text(`By: ${sale.recordedByName || sale.recordedByEmail || 'N/A'}`, startX, tempY);
            tempY += 12;
        }
        
        return tempY;
    };
    
    try {
        let currentColumnIndex = 0;
        let currentY = drawHeader(currentColumnIndex, false);
        const pageBottom = pageA4Height - a4Margin;
        
        const tableHead = [['#', 'Item', 'Qty', 'Rate', 'Total']];
        
        sale.items.forEach((item, index) => {
            const row = [
                (index + 1).toString(),
                item.productNameSnapshot,
                item.quantitySold.toString(),
                item.pricePerUnitSold.toFixed(2),
                item.total.toFixed(2)
            ];

            const tempDoc = new jsPDF() as jsPDFWithAutoTable; // Temp doc to calculate row height
             autoTable(tempDoc, {
                head: tableHead,
                body: [row],
                styles: { fontSize: 8, cellPadding: {top:1, bottom:1, left: 2, right: 2} },
                columnStyles: {
                    0: { cellWidth: contentWidth * 0.08 }, 1: { cellWidth: contentWidth * 0.42 },
                    2: { cellWidth: contentWidth * 0.15 }, 3: { cellWidth: contentWidth * 0.17 },
                    4: { cellWidth: contentWidth * 0.18 },
                },
             });
             const rowHeight = (tempDoc as any).lastAutoTable.finalY - (tempDoc as any).lastAutoTable.startY;

            if (currentY + rowHeight > pageBottom - 100) { // Check if space for row + footer
                currentColumnIndex++;
                if (currentColumnIndex >= 3) {
                    doc.addPage();
                    currentColumnIndex = 0;
                }
                currentY = drawHeader(currentColumnIndex, true);
            }
            
            autoTable(doc, {
                body: [row],
                startY: currentY,
                theme: 'plain',
                styles: { fontSize: 8, cellPadding: {top:1, bottom:1, left: 2, right: 2}, overflow: 'linebreak' },
                columnStyles: {
                   0: { cellWidth: contentWidth * 0.08, halign: 'center' }, 1: { cellWidth: contentWidth * 0.42, halign: 'left' },
                   2: { cellWidth: contentWidth * 0.15, halign: 'right' }, 3: { cellWidth: contentWidth * 0.17, halign: 'right' },
                   4: { cellWidth: contentWidth * 0.18, halign: 'right' },
                },
                margin: { left: (currentColumnIndex * columnWidth) + columnMargin, right: pageA4Width - ((currentColumnIndex * columnWidth) + columnWidth - columnMargin) },
                showHead: 'never',
            });
            currentY = (doc as any).lastAutoTable.finalY;
        });
        
        // Draw footer at the end of the last column
        const footerStartX = (currentColumnIndex * columnWidth) + columnMargin;
        currentY += 5;
        doc.setLineDashPattern([2, 2], 0);
        doc.line(footerStartX, currentY, footerStartX + contentWidth, currentY);
        doc.setLineDashPattern([], 0);
        currentY += 12;

        doc.setFontSize(9);
        const totalsX = footerStartX;
        const valuesX = footerStartX + contentWidth;

        const itemsSubtotal = sale.items.reduce((sum, item) => sum + item.total, 0);
        doc.setFont('helvetica', 'normal');
        doc.text('Subtotal:', totalsX, currentY); doc.text(`Rs. ${itemsSubtotal.toFixed(2)}`, valuesX, currentY, { align: 'right' });
        currentY += 11;
        
        if (sale.discountAmount && sale.discountAmount > 0) {
            doc.text('Discount:', totalsX, currentY); doc.text(`- Rs. ${sale.discountAmount.toFixed(2)}`, valuesX, currentY, { align: 'right' });
            currentY += 11;
        }
        if (sale.packagingCharges && sale.packagingCharges > 0) {
            doc.text('Packaging:', totalsX, currentY); doc.text(`Rs. ${sale.packagingCharges.toFixed(2)}`, valuesX, currentY, { align: 'right' });
            currentY += 11;
        }
        if (sale.transportCharges && sale.transportCharges > 0) {
            doc.text('Transport:', totalsX, currentY); doc.text(`Rs. ${sale.transportCharges.toFixed(2)}`, valuesX, currentY, { align: 'right' });
            currentY += 11;
        }
        
        doc.setFont('helvetica', 'bold');
        doc.text('Total Bill:', totalsX, currentY); doc.text(`Rs. ${sale.totalAmount.toFixed(2)}`, valuesX, currentY, { align: 'right' });
        currentY += 11;
        doc.setFont('helvetica', 'normal');

        doc.text('Paid:', totalsX, currentY); doc.text(`Rs. ${sale.totalPaidAmount.toFixed(2)}`, valuesX, currentY, { align: 'right' });
        currentY += 11;
        
        doc.setFont('helvetica', 'bold');
        doc.text('Due:', totalsX, currentY); doc.text(`Rs. ${sale.totalAmountDue.toFixed(2)}`, valuesX, currentY, { align: 'right' });
        currentY += 12;
        doc.setFont('helvetica', 'normal');
        
        doc.setFontSize(8);
        doc.text('Payment:', totalsX, currentY); doc.text(displayPaymentMethod, valuesX, currentY, { align: 'right' });
        currentY += 12;

        if (sale.notes && sale.notes.trim() !== "") {
            const notesLines = doc.splitTextToSize(sale.notes, contentWidth);
            doc.setFont('helvetica', 'bold');
            doc.text("Notes:", totalsX, currentY);
            currentY += 10;
            doc.setFont('helvetica', 'normal');
            doc.text(notesLines, totalsX, currentY);
            currentY += (notesLines.length * 8) + 5;
        }
        
        doc.setFontSize(8);
        doc.text("Thank you for your business!", footerStartX + contentWidth/2, currentY, { align: 'center' });
        currentY += 12;
        doc.text("***", footerStartX + contentWidth/2, currentY, { align: 'center' });
        
        doc.save(`A4-thermal-bill-${sale.id}.pdf`);
    } catch (error) {
      console.error("Error generating A4 multi-column PDF:", error);
      toast({ title: "Error Generating PDF", description: "Could not generate A4 thermal-style bill.", variant: "destructive" });
    } finally {
      setIsProcessingA4Thermal(false);
    }
  };


  const handlePreviewA4Bill = () => {
    setIsA4PreviewModalOpen(true);
  };

  const handleDownloadA4Pdf = () => {
    generateInvoicePDF('save', { shopDetails: currentShopDetails, documentType });
  };

  const handlePreviewThermalReceipt = () => {
    setIsThermalPreviewModalOpen(true);
  };

  const handleDownloadThermalReceipt = () => {
    generateThermalReceiptPDF('save', { shopDetails: currentShopDetails, documentType });
  };

  const handleGenerateA4ThermalLayout = () => {
    generateA4MultiReceiptPDF({ shopDetails: currentShopDetails });
  };


  const getStatusBadgeVariant = (status: Sale['paymentStatus']): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case 'paid':
        return 'default';
      case 'partially_paid':
        return 'secondary';
      case 'unpaid':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  const handleStatusChange = async (newStatus: Sale['paymentStatus']) => {
    if (!sale) return;
    setIsUpdatingStatus(true);

    const payload: UpdateSaleStatusPayload = {
      saleId: sale.id,
      newStatus: newStatus,
      currentTotalAmount: sale.totalAmount,
    };

    const result = await updateSalePaymentStatusAction(payload);
    if (result.success) {
      toast({ title: "Success", description: result.message });
      const updatedSale = await getSaleByIdAction(sale.id);
      setSale(updatedSale);
      if (updatedSale) {
        setEditingCustomerName(updatedSale.customerName || "");
        if (updatedSale.totalAmountDue > EPSILON) {
          setPaymentAmount(updatedSale.totalAmountDue.toFixed(2));
        } else {
          setPaymentAmount("");
        }
      }
    } else {
      toast({ title: "Error", description: result.message, variant: "destructive" });
    }
    setIsUpdatingStatus(false);
  };

  const handleRecordAdditionalPaymentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sale || !paymentAmount) return;

    const amountPaidNum = parseFloat(paymentAmount);
    if (isNaN(amountPaidNum) || amountPaidNum <= 0) {
      toast({ title: "Invalid Amount", description: "Please enter a valid positive amount.", variant: "destructive" });
      return;
    }
    if (amountPaidNum > sale.totalAmountDue + EPSILON) {
      toast({ title: "Overpayment", description: `Payment (Rs. ${amountPaidNum.toFixed(2)}) exceeds amount due (Rs. ${sale.totalAmountDue.toFixed(2)}).`, variant: "destructive" });
      return;
    }

    setIsSubmittingPayment(true);
    const payload: RecordAdditionalPaymentPayload = {
      saleId: sale.id,
      amountPaidNow: amountPaidNum,
      paymentMethod: paymentMethod,
      paymentNotes: paymentNotes.trim() === "" ? undefined : paymentNotes.trim(),
    };

    const result = await recordAdditionalPaymentAction(payload);
    if (result.success) {
      toast({ title: "Payment Recorded", description: result.message });
      setIsRecordPaymentDialogOpen(false);

      setPaymentAmount("");
      setPaymentMethod('cash');
      setPaymentNotes("");

      const updatedSale = await getSaleByIdAction(sale.id);
      setSale(updatedSale);
      if (updatedSale) {
        setEditingCustomerName(updatedSale.customerName || "");
        if (updatedSale.totalAmountDue > EPSILON) {
          setPaymentAmount(updatedSale.totalAmountDue.toFixed(2));
        } else {
          setPaymentAmount("");
        }
      }
    } else {
      toast({ title: "Error", description: result.message, variant: "destructive" });
    }
    setIsSubmittingPayment(false);
  };

  const handleEditCustomerNameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sale) return;
    if (!editingCustomerName.trim() && sale.customerName) {
        toast({ title: "Customer Name Required", description: "Customer name cannot be empty if it was previously set.", variant: "destructive" });
        return;
    }
    if (editingCustomerName.trim() === (sale.customerName || "")) {
        setIsEditCustomerNameDialogOpen(false);
        return;
    }

    setIsSubmittingCustomerName(true);
    const result = await updateSaleCustomerNameAction(sale.id, editingCustomerName.trim());
    if (result.success) {
        toast({ title: "Success", description: result.message });
        setIsEditCustomerNameDialogOpen(false);
        const updatedSale = await getSaleByIdAction(sale.id);
        setSale(updatedSale);
        if (updatedSale) {
            setEditingCustomerName(updatedSale.customerName || "");
        }
    } else {
        toast({ title: "Error", description: result.message, variant: "destructive" });
    }
    setIsSubmittingCustomerName(false);
  };

  const handleRequestEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sale) return;
    const reason = editRequestReason.trim();
    if (!reason) {
      toast({ title: "Reason Required", description: "Please describe what needs to be changed on this bill.", variant: "destructive" });
      return;
    }

    setIsSubmittingEditRequest(true);
    try {
      const billNo = formatBillNumber(sale.id, invoiceSettings.invoicePrefix);
      const result = await createAppAlertAction({
        type: 'sale_edit_request',
        title: `Bill Edit Request: ${billNo}`,
        message: `${reason} (Customer: ${sale.customerName || 'Walk-in'}, Total: Rs. ${sale.totalAmount.toFixed(2)})`,
        link: `/sales/${sale.id}`,
        targetId: sale.id,
      });

      if (result.success) {
        toast({ title: "Request Sent", description: "Owner has been notified via Dashboard Alerts." });
        setEditRequestReason("");
        setIsRequestEditDialogOpen(false);
      } else {
        toast({ title: "Error", description: result.message, variant: "destructive" });
      }
    } catch (error) {
      console.error("Failed to send bill edit request:", error);
      toast({ title: "Error", description: "Could not send edit request. Please try again.", variant: "destructive" });
    } finally {
      setIsSubmittingEditRequest(false);
    }
  };


  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link href={backToSalesUrl}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Back to Sales</span>
            </Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-headline">
            Sale Details
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button asChild variant="outline" className="flex-grow sm:flex-grow-0">
            <Link href={`/sales/returns/new?saleId=${sale.id}`}>
              <RotateCcw className="mr-2 h-4 w-4 text-primary" /> Return Items / Credit Note
            </Link>
          </Button>
          {session?.role === 'owner' && (
            <Button asChild variant="secondary" className="flex-grow sm:flex-grow-0">
              <Link href={`/sales/${sale.id}/edit`}>
                <Edit className="mr-2 h-4 w-4" /> Edit Sale
              </Link>
            </Button>
          )}
          {session?.role === 'staff' && (
            <Dialog open={isRequestEditDialogOpen} onOpenChange={setIsRequestEditDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="secondary" className="flex-grow sm:flex-grow-0">
                  <MessageSquarePlus className="mr-2 h-4 w-4" /> Request Edit
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Request Bill Edit</DialogTitle>
                  <DialogDescription>
                    Send an alert to the owner asking to update bill{' '}
                    <span className="font-mono font-semibold">
                      {formatBillNumber(sale.id, invoiceSettings.invoicePrefix)}
                    </span>
                    .
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleRequestEditSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="editRequestReason">What needs to be changed?</Label>
                    <Textarea
                      id="editRequestReason"
                      value={editRequestReason}
                      onChange={(e) => setEditRequestReason(e.target.value)}
                      placeholder="e.g., Wrong quantity entered for Sugar (should be 5 instead of 8), or wrong customer name."
                      rows={4}
                      maxLength={500}
                      required
                      disabled={isSubmittingEditRequest}
                    />
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsRequestEditDialogOpen(false)}
                      disabled={isSubmittingEditRequest}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSubmittingEditRequest || !editRequestReason.trim()}
                    >
                      {isSubmittingEditRequest ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageSquarePlus className="mr-2 h-4 w-4" />}
                      Send Request
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* ================= CLEAN PRINT BAR (Thermal default / A4 + Print A4 Thermal) ================= */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border bg-card p-3 shadow-sm">
        <Select value={documentType} onValueChange={(value: DocumentType) => setDocumentType(value)}>
          <SelectTrigger className="w-[130px] h-9" aria-label="Select Document Type">
            <FileText className="h-4 w-4 text-muted-foreground mr-1" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Invoice">Invoice</SelectItem>
            <SelectItem value="Estimate">Estimate</SelectItem>
            <SelectItem value="Quotation">Quotation</SelectItem>
          </SelectContent>
        </Select>

        {/* Format Checkboxes: Thermal (default) vs A4 */}
        <div
          className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 h-9"
          role="radiogroup"
          aria-label="Print format"
        >
          <label className="flex items-center gap-1.5 text-sm font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selectedPrintFormat === 'thermal80'}
              onChange={() => setSelectedPrintFormat('thermal80')}
              className="h-4 w-4 accent-primary rounded cursor-pointer"
            />
            <span>Thermal 80mm</span>
          </label>
          <span className="h-4 w-px bg-border" aria-hidden="true" />
          <label className="flex items-center gap-1.5 text-sm font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selectedPrintFormat === 'a4'}
              onChange={() => setSelectedPrintFormat('a4')}
              className="h-4 w-4 accent-primary rounded cursor-pointer"
            />
            <span>A4</span>
          </label>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            if (selectedPrintFormat === 'thermal80') {
              handlePreviewThermalReceipt();
            } else {
              handlePreviewA4Bill();
            }
          }}
          disabled={isUpdatingStatus}
          className="h-9 gap-1.5"
        >
          <Eye className="h-4 w-4" />
          Preview
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() => handleDirectPrint(selectedPrintFormat)}
          disabled={isUpdatingStatus}
          className="h-9 gap-1.5 font-semibold"
        >
          <Printer className="h-4 w-4" />
          Print {selectedPrintFormat === 'thermal80' ? 'Thermal' : 'A4'}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDownloadThermalReceipt}
          disabled={isProcessingThermalPdf || isUpdatingStatus}
          className="h-9 gap-1.5"
        >
          {isProcessingThermalPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Download Thermal
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleGenerateA4ThermalLayout}
          disabled={isProcessingA4Thermal || isUpdatingStatus}
          className="h-9 gap-1.5"
        >
          {isProcessingA4Thermal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
          Print A4 Thermal
        </Button>

        {session?.role === 'owner' && (
          <Button variant="ghost" size="sm" asChild className="h-9 text-xs gap-1.5 ml-auto">
            <Link href="/admin/settings?tab=billing">
              <Settings2 className="h-3.5 w-3.5" /> Customize Layout
            </Link>
          </Button>
        )}
      </div>


      <Card>
        <CardHeader className="flex flex-row justify-between items-start">
            <div>
                <CardTitle>Transaction Information</CardTitle>
                <CardDescription>
                    Details for sale transaction ID: {sale.id}
                </CardDescription>
            </div>
            {sale.totalAmountDue > EPSILON && (
                <Dialog open={isRecordPaymentDialogOpen} onOpenChange={setIsRecordPaymentDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="default" size="sm" onClick={() => {
                            setPaymentAmount(sale.totalAmountDue.toFixed(2));
                            setPaymentMethod('cash');
                            setPaymentNotes("");
                            setIsRecordPaymentDialogOpen(true);
                        }}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Record Payment
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                        <DialogTitle>Record Payment for Sale: {sale.id.substring(0,8)}...</DialogTitle>
                        <DialogDescription>
                            Current Amount Due: Rs. {sale.totalAmountDue.toFixed(2)}
                        </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleRecordAdditionalPaymentSubmit} className="space-y-4">
                            <div>
                                <Label htmlFor="paymentAmount">Amount Paid (Rs.)</Label>
                                <Input
                                id="paymentAmount"
                                type="number"
                                value={paymentAmount}
                                onChange={(e) => setPaymentAmount(e.target.value)}
                                step="0.01"
                                min="0.01"
                                max={sale.totalAmountDue.toFixed(2)}
                                required
                                disabled={isSubmittingPayment}
                                />
                            </div>
                            <div>
                                <Label htmlFor="paymentMethodDialog">Payment Method</Label>
                                <Select
                                    value={paymentMethod}
                                    onValueChange={(value) => setPaymentMethod(value as 'cash' | 'card' | 'online')}
                                    disabled={isSubmittingPayment}
                                >
                                <SelectTrigger id="paymentMethodDialog">
                                    <SelectValue placeholder="Select method" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="cash">Cash</SelectItem>
                                    <SelectItem value="card">Card</SelectItem>
                                    <SelectItem value="online">Online</SelectItem>
                                </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="paymentNotes">Notes (Optional)</Label>
                                <Input
                                id="paymentNotes"
                                value={paymentNotes}
                                onChange={(e) => setPaymentNotes(e.target.value)}
                                placeholder="e.g., Paid by customer's friend"
                                disabled={isSubmittingPayment}
                                />
                            </div>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setIsRecordPaymentDialogOpen(false)} disabled={isSubmittingPayment}>
                                Cancel
                                </Button>
                                <Button type="submit" disabled={isSubmittingPayment || !paymentAmount || parseFloat(paymentAmount) <= 0}>
                                {isSubmittingPayment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                Submit Payment
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-sm">
            <div className="flex items-center gap-1 flex-wrap">
                <strong>Customer:</strong>
                {sale.customerId ? (
                  <Link href={`/customers/${sale.customerId}`} className="text-primary hover:underline font-semibold inline-flex items-center gap-1">
                    {sale.customerName || 'Customer Profile'}
                    <UserCircle className="h-4 w-4" />
                  </Link>
                ) : (
                  <span>{sale.customerName || 'N/A'}</span>
                )}
                {sale.customerPhone && (
                  <span className="text-xs text-muted-foreground">({sale.customerPhone})</span>
                )}
                {sale.customerId && (
                  <Button variant="ghost" size="sm" asChild className="h-6 px-1.5 text-xs text-primary">
                    <Link href={`/customers/${sale.customerId}`}>View Ledger →</Link>
                  </Button>
                )}
                {canEditCustomerName && (
                    <Dialog open={isEditCustomerNameDialogOpen} onOpenChange={setIsEditCustomerNameDialogOpen}>
                        <DialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-6 w-6 ml-1" onClick={() => setEditingCustomerName(sale.customerName || "")}>
                                <Pencil className="h-3 w-3" />
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Edit Customer Name</DialogTitle>
                                <DialogDescription>Update the customer's name for this sale.</DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleEditCustomerNameSubmit} className="space-y-4">
                                <div>
                                    <Label htmlFor="editingCustomerName">New Customer Name</Label>
                                    <Input
                                        id="editingCustomerName"
                                        value={editingCustomerName}
                                        onChange={(e) => setEditingCustomerName(e.target.value)}
                                        placeholder="Enter customer name"
                                        disabled={isSubmittingCustomerName}
                                        maxLength={100}
                                    />
                                </div>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setIsEditCustomerNameDialogOpen(false)} disabled={isSubmittingCustomerName}>
                                        Cancel
                                    </Button>
                                    <Button type="submit" disabled={isSubmittingCustomerName || editingCustomerName.trim() === (sale.customerName || "")}>
                                        {isSubmittingCustomerName ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                        Save Name
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                )}
            </div>
            <div><strong>Sale Date:</strong> {new Date(sale.saleDate).toLocaleDateString()}</div>
            <div>
              <strong>Sale Type:</strong>{' '}
              <Badge variant={sale.saleType === 'retail' ? "secondary" : "default"} className="ml-1 capitalize text-xs">
                {sale.saleType === 'retail' ? '🛍️ Retail Bill' : '🏢 Wholesale Bill'}
              </Badge>
            </div>
            <div>
                <strong>Payment Method:</strong>
                <span className="capitalize ml-1">{displayPaymentMethod}</span>
            </div>
            <div className="flex items-center gap-2">
              <strong>Status:</strong>
              <Badge variant={getStatusBadgeVariant(sale.paymentStatus)} className="ml-1 capitalize">
                {sale.paymentStatus.replace('_', ' ')}
              </Badge>
              {session?.role === 'owner' && (
                <Select
                  value={sale.paymentStatus}
                  onValueChange={(value) => handleStatusChange(value as Sale['paymentStatus'])}
                  disabled={isUpdatingStatus}
                >
                  <SelectTrigger className="h-8 w-[150px] text-xs ml-2" aria-label="Change payment status">
                    {isUpdatingStatus ? <Loader2 className="h-3 w-3 animate-spin mr-1"/> : <Edit className="h-3 w-3 mr-1" />}
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="partially_paid">Partially Paid</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            {(sale.recordedByName || sale.recordedByEmail) && (
                 <div className="flex items-center gap-1">
                    <UserCircle className="h-4 w-4 text-muted-foreground" />
                    <strong>Recorded by:</strong> {sale.recordedByName || sale.recordedByEmail}
                </div>
            )}
            {sale.notes && <div className="md:col-span-full"><strong>Notes:</strong> {sale.notes}</div>}
          </div>
          <div className="mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            <div className="font-medium">Total Bill: <span className="font-semibold">Rs. {sale.totalAmount.toFixed(2)}</span></div>
            <div className="font-medium">Total Paid: <span className="font-semibold text-green-600">Rs. {sale.totalPaidAmount.toFixed(2)}</span></div>
            <div className="font-medium">Amount Due: <span className={cn("font-semibold", sale.totalAmountDue > EPSILON ? "text-destructive" : "text-green-600")}>Rs. {sale.totalAmountDue.toFixed(2)}</span></div>
            {(sale.discountAmount && sale.discountAmount > 0) && (
              <div className="text-xs text-emerald-600 font-medium">
                Discount ({sale.discountType === 'percentage' ? `${sale.discountValue}%` : 'Flat'}): - Rs. {sale.discountAmount.toFixed(2)}
              </div>
            )}
            {(sale.packagingCharges && sale.packagingCharges > 0) && <div className="text-xs text-muted-foreground">Packaging: Rs. {sale.packagingCharges.toFixed(2)}</div>}
            {(sale.transportCharges && sale.transportCharges > 0) && <div className="text-xs text-muted-foreground">Transport: Rs. {sale.transportCharges.toFixed(2)}</div>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Items Sold</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">SL</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Qty</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">UOM</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Rate (Rs.)</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Amount (Rs.)</th>
                </tr>
              </thead>
              <tbody className="bg-card divide-y divide-border">
                {sale.items.map((item, index) => (
                  <tr key={`${item.productId || 'adhoc'}-${index}`}>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground text-center">{index + 1}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-foreground">{item.productNameSnapshot}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground text-right">{item.quantitySold.toFixed(2)}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground">{item.soldUnit.toUpperCase()}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground text-right">{item.pricePerUnitSold.toFixed(2)}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground text-right">{item.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {sale.paymentHistory && sale.paymentHistory.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payment History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Date</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">Amount Paid (Rs.)</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Method</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="bg-card divide-y divide-border">
                  {sale.paymentHistory.map((payment, index) => (
                    <tr key={index}>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground">{new Date(payment.date).toLocaleString()}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground text-right">{payment.amount.toFixed(2)}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground capitalize">{payment.paymentMethod?.replace('_', ' ') || 'N/A'}</td>
                      <td className="px-4 py-2 whitespace-normal text-sm text-muted-foreground max-w-xs" title={payment.notes}>{payment.notes || '-'}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-muted-foreground">{payment.recordedByName || payment.recordedByEmail || 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {returnsHistory.length > 0 && (
        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-primary" /> Returns & Credit Notes ({returnsHistory.length})
              </CardTitle>
              <CardDescription>
                Customer returns and credit vouchers issued against this invoice.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={`/sales/returns/new?saleId=${sale.id}`}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> New Return
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Return #</th>
                    <th className="px-4 py-2 text-left font-medium">Date</th>
                    <th className="px-4 py-2 text-left font-medium">Items Returned</th>
                    <th className="px-4 py-2 text-left font-medium">Reason</th>
                    <th className="px-4 py-2 text-right font-medium">Credit Total (Rs.)</th>
                    <th className="px-4 py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-card divide-y divide-border">
                  {returnsHistory.map((ret) => (
                    <tr key={ret.id} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-mono font-semibold text-primary whitespace-nowrap">
                        <Link href={`/sales/returns/${ret.id}`} className="hover:underline">
                          {ret.returnNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground text-xs whitespace-nowrap">{ret.returnDate}</td>
                      <td className="px-4 py-2.5 max-w-xs">
                        <div className="flex flex-wrap gap-1">
                          {ret.items.map((item, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs font-normal">
                              {item.quantityReturned} {item.unit} {item.productNameSnapshot}
                              {item.condition === 'damaged' && ' (Damaged)'}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground max-w-xs truncate">{ret.returnReason}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-foreground whitespace-nowrap">
                        Rs. {ret.totalReturnAmount.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Button asChild size="sm" variant="ghost" className="h-7 text-xs">
                          <Link href={`/sales/returns/${ret.id}`}>
                            View Voucher
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}


      <Dialog open={isA4PreviewModalOpen} onOpenChange={setIsA4PreviewModalOpen}>
        <DialogContent className="max-w-4xl h-[90vh] flex flex-col p-0">
          <DialogHeader className="p-4 border-b flex flex-row items-center justify-between space-y-0 pr-12">
            <DialogTitle>{documentType} Preview (A4 Wholesale)</DialogTitle>
            <Button
              size="sm"
              onClick={() => {
                setIsA4PreviewModalOpen(false);
                handleDirectPrint('a4');
              }}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" /> Print A4
            </Button>
          </DialogHeader>
          <div className="flex-1 p-4 overflow-y-auto bg-muted/50">
            <div className="max-w-[794px] mx-auto shadow-md bg-white rounded-md overflow-hidden">
              <WholesaleA4BillTemplate
                sale={sale}
                settings={invoiceSettings}
                documentType={documentType}
                pageUrlForQr={pageUrlForQr}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isThermalPreviewModalOpen} onOpenChange={setIsThermalPreviewModalOpen}>
        <DialogContent className="max-w-sm sm:max-w-md h-[85vh] flex flex-col p-0">
          <DialogHeader className="p-4 border-b flex flex-row items-center justify-between space-y-0 pr-12">
            <DialogTitle>Thermal 80mm Preview</DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleDownloadThermalReceipt}
                disabled={isProcessingThermalPdf}
                className="gap-1.5"
              >
                {isProcessingThermalPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                Download
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setIsThermalPreviewModalOpen(false);
                  handleDirectPrint('thermal80');
                }}
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" /> Print Thermal
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 p-4 overflow-y-auto bg-muted/50 flex justify-center items-start">
            <Thermal80mmReceiptTemplate
              sale={sale}
              settings={invoiceSettings}
              documentType={documentType}
              pageUrlForQr={pageUrlForQr}
              isPreview
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Direct Print Portal (hidden on screen, sole visible element during native print dialog) */}
      {isMounted &&
        createPortal(
          <div id="bill-print-root">
            {activePrintMode === 'thermal80' ? (
              <Thermal80mmReceiptTemplate
                sale={sale}
                settings={invoiceSettings}
                documentType={documentType}
                pageUrlForQr={pageUrlForQr}
              />
            ) : activePrintMode === 'a4' ? (
              <WholesaleA4BillTemplate
                sale={sale}
                settings={invoiceSettings}
                documentType={documentType}
                pageUrlForQr={pageUrlForQr}
              />
            ) : null}
          </div>,
          document.body
        )}

    </div>
  );
}

