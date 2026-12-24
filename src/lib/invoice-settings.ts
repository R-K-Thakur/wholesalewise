import type { InvoiceSettings, Sale } from './types';

export const INVOICE_COLOR_PRESETS = [
  { label: 'Classic Navy', value: '#1e3a5f' },
  { label: 'Deep Teal', value: '#0f766e' },
  { label: 'Slate Blue', value: '#334155' },
  { label: 'Royal Indigo', value: '#3730a3' },
  { label: 'Forest Green', value: '#166534' },
  { label: 'Charcoal', value: '#18181b' },
  { label: 'Muted Teal', value: '#73a7b3' },
] as const;

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  shopName: 'ROHAN VARIETY STORE',
  shopTagline: 'Wholesale & Retail General Merchant',
  shopAddress: '',
  shopContact: '',
  gstNumber: '',
  invoicePrimaryColor: '#1e3a5f',
  invoicePrefix: 'RVS',
  defaultPrintMode: 'thermal80',
  bankName: '',
  bankAccountNumber: '10190002978498',
  bankIfscCode: 'BDBL0001320',
  bankAccountHolder: 'ROHAN VARIETY STORE',
  upiId: '',
  termsAndConditions: [
    'Goods once sold will not be taken back or exchanged.',
    'All disputes subject to local jurisdiction only.',
  ],
  footerNote: 'Thank you for your business! Visit again.',
  thermalHeaderNote: '',
  showBankDetails: true,
  showUpiOnBill: true,
  showQrCode: true,
  showAmountInWords: true,
  showPaymentDetails: true,
  showTerms: true,
  showSignatory: true,
  showRecordedBy: true,
  showBillType: true,
  showNotes: true,
  showItemSerialNo: true,
};

/**
 * Merges saved admin invoice settings with defaults and optional session fallbacks
 * so existing shop details (name, address, contact) appear automatically.
 */
export function resolveInvoiceSettings(
  saved?: Partial<InvoiceSettings> | null,
  sessionFallback?: {
    shopName?: string;
    shopAddress?: string;
    shopContact?: string;
    invoicePrimaryColor?: string;
  } | null
): InvoiceSettings {
  const s = saved || {};
  const shopName =
    (s.shopName && s.shopName.trim()) ||
    (sessionFallback?.shopName && sessionFallback.shopName.trim()) ||
    DEFAULT_INVOICE_SETTINGS.shopName;
  const shopAddress =
    (s.shopAddress && s.shopAddress.trim()) ||
    (sessionFallback?.shopAddress && sessionFallback.shopAddress.trim()) ||
    '';
  const shopContact =
    (s.shopContact && s.shopContact.trim()) ||
    (sessionFallback?.shopContact && sessionFallback.shopContact.trim()) ||
    '';
  const invoicePrimaryColor =
    s.invoicePrimaryColor && /^#[0-9A-F]{6}$/i.test(s.invoicePrimaryColor)
      ? s.invoicePrimaryColor
      : sessionFallback?.invoicePrimaryColor && /^#[0-9A-F]{6}$/i.test(sessionFallback.invoicePrimaryColor)
      ? sessionFallback.invoicePrimaryColor
      : DEFAULT_INVOICE_SETTINGS.invoicePrimaryColor;

  return {
    ...DEFAULT_INVOICE_SETTINGS,
    ...s,
    shopName,
    shopAddress,
    shopContact,
    invoicePrimaryColor,
    defaultPrintMode: s.defaultPrintMode === 'a4' ? 'a4' : 'thermal80',
    termsAndConditions: Array.isArray(s.termsAndConditions)
      ? s.termsAndConditions.filter((t) => typeof t === 'string' && t.trim() !== '')
      : DEFAULT_INVOICE_SETTINGS.termsAndConditions,
  };
}

export function formatBillNumber(saleId: string, prefix?: string): string {
  const shortId = saleId.substring(0, 8).toUpperCase();
  const cleanPrefix = (prefix || '').trim().toUpperCase();
  return cleanPrefix ? `${cleanPrefix}-${shortId}` : shortId;
}

export function buildUpiPaymentUri(
  settings: InvoiceSettings,
  amount: number,
  billNumber: string
): string | null {
  const upiId = settings.upiId?.trim();
  if (!upiId) return null;
  const params = new URLSearchParams({
    pa: upiId,
    pn: settings.shopName || 'Store',
    cu: 'INR',
    tn: `Bill ${billNumber}`,
  });
  if (amount > 0) {
    params.set('am', amount.toFixed(2));
  }
  return `upi://pay?${params.toString()}`;
}

export function getDisplayPaymentMethod(sale: Sale): string {
  const reversedHistory = [...(sale.paymentHistory || [])].reverse();
  const lastConcrete = reversedHistory.find(
    (p) => p.paymentMethod && p.paymentMethod !== 'manual_adjustment'
  );
  if (lastConcrete?.paymentMethod) {
    return lastConcrete.paymentMethod.charAt(0).toUpperCase() + lastConcrete.paymentMethod.slice(1);
  }
  if (sale.paymentMethod) {
    return sale.paymentMethod.charAt(0).toUpperCase() + sale.paymentMethod.slice(1);
  }
  return 'N/A';
}

// Convert number to words (Indian numbering system: Crore, Lakh, Thousand, Hundred)
export function numberToWordsINR(num: number): string {
  const clean = Math.max(0, Math.trunc(num));
  if (clean === 0) return 'Zero';

  const a = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (n: number): string => {
    if (n > 19) return `${b[Math.floor(n / 10)]} ${a[n % 10]}`.trim();
    return a[n];
  };

  let rem = clean;
  let words = '';

  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  if (crore > 0) words += `${inWords(crore)} Crore `;

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) words += `${inWords(lakh)} Lakh `;

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) words += `${inWords(thousand)} Thousand `;

  const hundred = Math.floor(rem / 100);
  rem %= 100;
  if (hundred > 0) words += `${inWords(hundred)} Hundred `;

  if (rem > 0) words += inWords(rem);

  return words.trim();
}

export function formatAmountInWords(amount: number): string {
  const rupees = Math.trunc(Math.max(0, amount));
  const paise = Math.round((Math.max(0, amount) - rupees) * 100);
  let text = `Rupees ${numberToWordsINR(rupees)}`;
  if (paise > 0) {
    text += ` and ${numberToWordsINR(paise)} Paise`;
  }
  return `${text} Only`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [30, 58, 95];
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [30, 58, 95];
  return [r, g, b];
}

export function sampleSaleForPreview(): Sale {
  const now = new Date().toISOString();
  return {
    id: 'RVS842093A1B',
    saleType: 'wholesale',
    saleDate: now.split('T')[0],
    createdAt: now,
    updatedAt: now,
    customerName: 'Sharma General Store',
    customerPhone: '+91 98765 43210',
    paymentMethod: 'online',
    paymentStatus: 'partially_paid',
    totalAmount: 4720,
    totalPaidAmount: 3000,
    totalAmountDue: 1720,
    packagingCharges: 50,
    transportCharges: 100,
    recordedByName: 'Admin',
    notes: 'Deliver before 6 PM. Check carton seal.',
    paymentHistory: [
      {
        date: now,
        amount: 3000,
        paymentMethod: 'online',
        recordedByName: 'Admin',
      },
    ],
    items: [
      {
        productNameSnapshot: 'Coconut Hair Oil 200ml',
        quantitySold: 24,
        soldUnit: 'piece',
        baseUnitSnapshot: 'piece',
        pricePerUnitSold: 85,
        total: 2040,
      },
      {
        productNameSnapshot: 'Steel Serving Bowl Set (Large)',
        quantitySold: 6,
        soldUnit: 'box',
        baseUnitSnapshot: 'piece',
        pricePerUnitSold: 310,
        total: 1860,
      },
      {
        productNameSnapshot: 'Matte Lip Gloss Assorted Shade',
        quantitySold: 12,
        soldUnit: 'dozen',
        baseUnitSnapshot: 'piece',
        pricePerUnitSold: 55.83,
        total: 670,
      },
    ],
  };
}
