"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { flushSync } from "react-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getInvoiceSettingsAction, saveInvoiceSettingsAction } from "@/app/(app)/admin/actions";
import type { BillPrintMode, InvoiceSettings } from "@/lib/types";
import {
  DEFAULT_INVOICE_SETTINGS,
  INVOICE_COLOR_PRESETS,
  sampleSaleForPreview,
} from "@/lib/invoice-settings";
import {
  Thermal80mmReceiptTemplate,
  WholesaleA4BillTemplate,
  triggerDirectPrint,
} from "@/components/billing/bill-print-templates";
import {
  Loader2,
  Save,
  RotateCcw,
  Store,
  Landmark,
  FileText,
  Printer,
  Palette,
  SlidersHorizontal,
  Receipt,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function BillSettingsTab() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<InvoiceSettings>(DEFAULT_INVOICE_SETTINGS);
  const [termsText, setTermsText] = useState(DEFAULT_INVOICE_SETTINGS.termsAndConditions.join("\n"));
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState<BillPrintMode>("a4");
  const [activePrintMode, setActivePrintMode] = useState<BillPrintMode | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const sampleSale = useMemo(() => sampleSaleForPreview(), []);

  useEffect(() => {
    setIsMounted(true);
    async function load() {
      setIsLoading(true);
      try {
        const fetched = await getInvoiceSettingsAction();
        setSettings(fetched);
        setTermsText((fetched.termsAndConditions || []).join("\n"));
        setPreviewMode(fetched.defaultPrintMode === "thermal80" ? "thermal80" : "a4");
      } catch {
        toast({
          title: "Error",
          description: "Could not load bill layout settings.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [toast]);

  const effectiveSettings = useMemo<InvoiceSettings>(() => {
    return {
      ...settings,
      termsAndConditions: termsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    };
  }, [settings, termsText]);

  const updateField = <K extends keyof InvoiceSettings>(key: K, value: InvoiceSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const result = await saveInvoiceSettingsAction(effectiveSettings);
      if (result.success && result.settings) {
        setSettings(result.settings);
        setTermsText(result.settings.termsAndConditions.join("\n"));
        toast({ title: "Saved!", description: result.message });
      } else {
        toast({ title: "Error", description: result.message, variant: "destructive" });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save settings.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSettings({
      ...DEFAULT_INVOICE_SETTINGS,
      shopAddress: settings.shopAddress,
      shopContact: settings.shopContact,
    });
    setTermsText(DEFAULT_INVOICE_SETTINGS.termsAndConditions.join("\n"));
    toast({
      title: "Defaults Restored",
      description: "Click 'Save Bill Settings' to apply these changes.",
    });
  };

  const handleTestPrint = (mode: BillPrintMode) => {
    triggerDirectPrint(mode, (nextMode) => {
      flushSync(() => {
        setActivePrintMode(nextMode);
      });
    });
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Loading bill &amp; print settings...</p>
      </div>
    );
  }

  const toggleOptions: { key: keyof InvoiceSettings; label: string; desc: string }[] = [
    { key: "showBillType", label: "Wholesale / Retail Badge", desc: "Show sale type tag on header" },
    { key: "showItemSerialNo", label: "Item Serial Numbers", desc: "Show # column for items" },
    { key: "showAmountInWords", label: "Amount in Words", desc: "Rupees in words (A4 bill)" },
    { key: "showBankDetails", label: "Bank Details", desc: "Account no, IFSC & holder name" },
    { key: "showUpiOnBill", label: "UPI ID & Payment QR", desc: "Uses UPI ID for scannable payment QR" },
    { key: "showQrCode", label: "QR Code", desc: "Payment QR (if UPI set) or bill link QR" },
    { key: "showPaymentDetails", label: "Paid & Balance Due", desc: "Show paid amount and due status" },
    { key: "showNotes", label: "Order Notes", desc: "Print sale notes if added" },
    { key: "showTerms", label: "Terms & Conditions", desc: "Show terms at bottom of bill" },
    { key: "showSignatory", label: "Authorized Signatory", desc: "Signature block on A4 bill" },
    { key: "showRecordedBy", label: "Billed By Staff Name", desc: "Show staff/owner who made the bill" },
  ];

  return (
    <div className="space-y-6">
      {/* Top Info + Actions Bar */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Printer className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="font-semibold text-foreground">
              Bill Layout &amp; Direct Print Settings
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Customize your <strong>A4 Wholesale Bill</strong> and <strong>80mm Thermal Receipt</strong> once here. All owners and staff will use this exact layout when printing on Windows, Android, or iOS.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={handleResetDefaults} disabled={isSaving}>
            <RotateCcw className="h-4 w-4 mr-1.5" /> Reset
          </Button>
          <Button type="button" size="sm" onClick={handleSave} disabled={isSaving} className="gap-1.5">
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Bill Settings
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Configuration Cards */}
        <div className="xl:col-span-6 space-y-5">
          {/* 1. Shop Identity */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Store className="h-4 w-4 text-primary" /> Shop Identity &amp; Branding
              </CardTitle>
              <CardDescription>Displayed at the top of both A4 Wholesale Bills and 80mm Thermal Receipts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="bill-shopName">Shop Name</Label>
                  <Input
                    id="bill-shopName"
                    value={settings.shopName}
                    onChange={(e) => updateField("shopName", e.target.value)}
                    placeholder="ROHAN VARIETY STORE"
                    maxLength={100}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bill-prefix">Bill Number Prefix</Label>
                  <Input
                    id="bill-prefix"
                    value={settings.invoicePrefix}
                    onChange={(e) => updateField("invoicePrefix", e.target.value.toUpperCase())}
                    placeholder="RVS"
                    maxLength={10}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bill-tagline">Shop Tagline / Business Line</Label>
                <Input
                  id="bill-tagline"
                  value={settings.shopTagline}
                  onChange={(e) => updateField("shopTagline", e.target.value)}
                  placeholder="Wholesale & Retail General Merchant"
                  maxLength={120}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bill-address">Full Shop Address</Label>
                <Textarea
                  id="bill-address"
                  value={settings.shopAddress}
                  onChange={(e) => updateField("shopAddress", e.target.value)}
                  placeholder="Market Road, City, State - PIN Code"
                  rows={2}
                  maxLength={250}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="bill-contact">Phone / Contact</Label>
                  <Input
                    id="bill-contact"
                    value={settings.shopContact}
                    onChange={(e) => updateField("shopContact", e.target.value)}
                    placeholder="+91 98765 43210"
                    maxLength={100}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bill-gst">GSTIN (Optional)</Label>
                  <Input
                    id="bill-gst"
                    value={settings.gstNumber}
                    onChange={(e) => updateField("gstNumber", e.target.value.toUpperCase())}
                    placeholder="e.g. 19ABCDE1234F1Z5"
                    maxLength={20}
                  />
                </div>
              </div>

              {/* Default Print Mode */}
              <div className="space-y-2 pt-1">
                <Label>Default Print Type (highlighted on bill page)</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateField("defaultPrintMode", "thermal80");
                      setPreviewMode("thermal80");
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border p-2.5 text-sm font-medium transition-all",
                      settings.defaultPrintMode === "thermal80"
                        ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    )}
                  >
                    <Receipt className="h-4 w-4" />
                    <span>Thermal 80mm</span>
                    {settings.defaultPrintMode === "thermal80" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateField("defaultPrintMode", "a4");
                      setPreviewMode("a4");
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-lg border p-2.5 text-sm font-medium transition-all",
                      settings.defaultPrintMode === "a4"
                        ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    )}
                  >
                    <FileText className="h-4 w-4" />
                    <span>A4 Wholesale Bill</span>
                    {settings.defaultPrintMode === "a4" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                </div>
              </div>

              {/* Accent Color */}
              <div className="space-y-2 pt-1">
                <Label className="flex items-center gap-1.5">
                  <Palette className="h-4 w-4 text-primary" /> A4 Bill Accent Color
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  {INVOICE_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      title={preset.label}
                      onClick={() => updateField("invoicePrimaryColor", preset.value)}
                      className={cn(
                        "h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                        settings.invoicePrimaryColor.toLowerCase() === preset.value.toLowerCase()
                          ? "border-foreground scale-110 ring-2 ring-primary/40"
                          : "border-transparent"
                      )}
                      style={{ backgroundColor: preset.value }}
                    />
                  ))}
                  <div className="flex items-center gap-2 ml-1">
                    <Input
                      type="color"
                      value={settings.invoicePrimaryColor}
                      onChange={(e) => updateField("invoicePrimaryColor", e.target.value)}
                      className="h-8 w-11 p-0.5 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-muted-foreground uppercase">
                      {settings.invoicePrimaryColor}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2. Bank & UPI Details */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Landmark className="h-4 w-4 text-primary" /> Bank &amp; UPI Payment Details
              </CardTitle>
              <CardDescription>
                Printed on A4 Wholesale Bills. If you enter a UPI ID, bills automatically generate a scannable payment QR code!
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="bill-bankHolder">Account Holder Name</Label>
                  <Input
                    id="bill-bankHolder"
                    value={settings.bankAccountHolder}
                    onChange={(e) => updateField("bankAccountHolder", e.target.value)}
                    placeholder="ROHAN VARIETY STORE"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bill-bankName">Bank Name (Optional)</Label>
                  <Input
                    id="bill-bankName"
                    value={settings.bankName}
                    onChange={(e) => updateField("bankName", e.target.value)}
                    placeholder="e.g. Bandhan Bank"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bill-bankAc">Account Number</Label>
                  <Input
                    id="bill-bankAc"
                    value={settings.bankAccountNumber}
                    onChange={(e) => updateField("bankAccountNumber", e.target.value)}
                    placeholder="10190002978498"
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bill-bankIfsc">IFSC Code</Label>
                  <Input
                    id="bill-bankIfsc"
                    value={settings.bankIfscCode}
                    onChange={(e) => updateField("bankIfscCode", e.target.value.toUpperCase())}
                    placeholder="BDBL0001320"
                    className="font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-upi">UPI ID (Optional — enables auto payment QR)</Label>
                <Input
                  id="bill-upi"
                  value={settings.upiId}
                  onChange={(e) => updateField("upiId", e.target.value)}
                  placeholder="e.g. rohanstore@okaxis"
                  className="font-mono"
                />
              </div>
            </CardContent>
          </Card>

          {/* 3. Terms & Footer */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> Terms, Thermal Header &amp; Footer
              </CardTitle>
              <CardDescription>Customize printed messages and terms &amp; conditions (one point per line).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="bill-thermalNote">Thermal 80mm Header Note (Optional)</Label>
                <Input
                  id="bill-thermalNote"
                  value={settings.thermalHeaderNote}
                  onChange={(e) => updateField("thermalHeaderNote", e.target.value)}
                  placeholder="Leave blank to use Shop Tagline"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-terms">Terms &amp; Conditions (One line per point)</Label>
                <Textarea
                  id="bill-terms"
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  rows={3}
                  placeholder={"Goods once sold will not be taken back.\nAll disputes subject to local jurisdiction only."}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-footer">Footer Thank You Message</Label>
                <Input
                  id="bill-footer"
                  value={settings.footerNote}
                  onChange={(e) => updateField("footerNote", e.target.value)}
                  placeholder="Thank you for your business! Visit again."
                  maxLength={120}
                />
              </div>
            </CardContent>
          </Card>

          {/* 4. Visible Sections */}
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-primary" /> Show / Hide Bill Sections
              </CardTitle>
              <CardDescription>Toggle which details appear on printed bills and downloaded PDFs.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {toggleOptions.map((opt) => (
                  <div
                    key={opt.key}
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground leading-tight">{opt.label}</p>
                      <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">{opt.desc}</p>
                    </div>
                    <Switch
                      checked={Boolean(settings[opt.key])}
                      onCheckedChange={(checked) => updateField(opt.key, checked as any)}
                      aria-label={opt.label}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleResetDefaults} disabled={isSaving}>
              <RotateCcw className="h-4 w-4 mr-1.5" /> Reset Defaults
            </Button>
            <Button type="button" onClick={handleSave} disabled={isSaving} className="gap-1.5">
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Bill Settings
            </Button>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live Preview */}
        <div className="xl:col-span-6 xl:sticky xl:top-20 space-y-3">
          <Card className="shadow-sm">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  Live Bill Preview
                  <Badge variant="outline" className="text-[10px]">Sample Data</Badge>
                </CardTitle>
                <CardDescription>Updates instantly as you edit settings.</CardDescription>
              </div>
              <div className="inline-flex rounded-lg border bg-muted/60 p-1 gap-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPreviewMode("a4")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1",
                    previewMode === "a4"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileText className="h-3.5 w-3.5" /> A4 Wholesale
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("thermal80")}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1",
                    previewMode === "thermal80"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Receipt className="h-3.5 w-3.5" /> Thermal 80mm
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-muted/50 p-3 sm:p-4 overflow-x-auto border">
                {previewMode === "a4" ? (
                  <WholesaleA4BillTemplate
                    sale={sampleSale}
                    settings={effectiveSettings}
                    documentType="Invoice"
                    pageUrlForQr="https://example.com/sales/sample"
                    isPreview
                  />
                ) : (
                  <Thermal80mmReceiptTemplate
                    sale={sampleSale}
                    settings={effectiveSettings}
                    documentType="Invoice"
                    pageUrlForQr="https://example.com/sales/sample"
                    isPreview
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTestPrint("thermal80")}
                  className="gap-1.5"
                >
                  <Receipt className="h-4 w-4" /> Test Print 80mm
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTestPrint("a4")}
                  className="gap-1.5"
                >
                  <Printer className="h-4 w-4" /> Test Print A4
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Portal for Test Print (hidden on screen, sole visible element during print) */}
      {isMounted &&
        createPortal(
          <div id="bill-print-root">
            {activePrintMode === "thermal80" ? (
              <Thermal80mmReceiptTemplate
                sale={sampleSale}
                settings={effectiveSettings}
                documentType="Invoice"
                pageUrlForQr="https://example.com/sales/sample"
              />
            ) : activePrintMode === "a4" ? (
              <WholesaleA4BillTemplate
                sale={sampleSale}
                settings={effectiveSettings}
                documentType="Invoice"
                pageUrlForQr="https://example.com/sales/sample"
              />
            ) : null}
          </div>,
          document.body
        )}
    </div>
  );
}
