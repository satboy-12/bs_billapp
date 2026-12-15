/**
 * Integer-paise money arithmetic utilities to avoid floating-point precision errors.
 * 1 INR = 100 paise.
 */

export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? parseFloat(rupees) : rupees;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatINR(paise: number): string {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatINRPlain(paise: number): string {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return TENS[t] + (o > 0 ? ' ' + ONES[o] : '');
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h === 0) return twoDigitsToWords(rem);
  return ONES[h] + ' Hundred' + (rem > 0 ? ' ' + twoDigitsToWords(rem) : '');
}

/**
 * Converts an amount in paise to Indian currency words (Crores, Lakhs, Thousands, Hundreds, Paise).
 */
export function paiseToIndianWords(paise: number): string {
  const absPaise = Math.abs(Math.round(paise));
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  if (rupees === 0 && remPaise === 0) {
    return 'Zero Rupees Only';
  }

  const parts: string[] = [];
  let r = rupees;

  const crores = Math.floor(r / 10000000);
  r %= 10000000;
  if (crores > 0) parts.push(`${threeDigitsToWords(crores)} Crore`);

  const lakhs = Math.floor(r / 100000);
  r %= 100000;
  if (lakhs > 0) parts.push(`${twoDigitsToWords(lakhs)} Lakh`);

  const thousands = Math.floor(r / 1000);
  r %= 1000;
  if (thousands > 0) parts.push(`${twoDigitsToWords(thousands)} Thousand`);

  if (r > 0) parts.push(threeDigitsToWords(r));

  let result = parts.length > 0 ? `${parts.join(' ')} Rupees` : '';
  if (remPaise > 0) {
    result += (result ? ' and ' : '') + `${twoDigitsToWords(remPaise)} Paise`;
  }
  return `${result} Only`;
}

export interface InvoiceCalculationInput {
  items: Array<{ quantity: number; ratePaise: number }>;
  discountType: 'none' | 'fixed' | 'percentage';
  discountValue: number; // paise if fixed, percentage (0-100) if percentage
  voucherDiscountPaise?: number;
  gstMode: 'none' | 'cgst_sgst' | 'igst';
  cgstRatePercent?: number;
  sgstRatePercent?: number;
  igstRatePercent?: number;
}

export interface InvoiceCalculationResult {
  subtotalPaise: number;
  discountAmountPaise: number;
  voucherDiscountPaise: number;
  taxableAmountPaise: number;
  cgstAmountPaise: number;
  sgstAmountPaise: number;
  igstAmountPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
}

export function calculateInvoiceTotals(input: InvoiceCalculationInput): InvoiceCalculationResult {
  const subtotalPaise = input.items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Math.round(Number(item.ratePaise) || 0));
    return sum + Math.round(qty * rate);
  }, 0);

  let discountAmountPaise = 0;
  if (input.discountType === 'fixed') {
    discountAmountPaise = Math.min(subtotalPaise, Math.max(0, Math.round(input.discountValue)));
  } else if (input.discountType === 'percentage') {
    const pct = Math.min(100, Math.max(0, input.discountValue));
    discountAmountPaise = Math.round((subtotalPaise * pct) / 100);
  }

  const afterManualDiscount = Math.max(0, subtotalPaise - discountAmountPaise);
  const voucherDiscountPaise = Math.min(
    afterManualDiscount,
    Math.max(0, Math.round(input.voucherDiscountPaise || 0))
  );

  const taxableAmountPaise = Math.max(0, afterManualDiscount - voucherDiscountPaise);

  let cgstAmountPaise = 0;
  let sgstAmountPaise = 0;
  let igstAmountPaise = 0;

  if (input.gstMode === 'cgst_sgst') {
    const cgstRate = input.cgstRatePercent ?? 9;
    const sgstRate = input.sgstRatePercent ?? 9;
    cgstAmountPaise = Math.round((taxableAmountPaise * cgstRate) / 100);
    sgstAmountPaise = Math.round((taxableAmountPaise * sgstRate) / 100);
  } else if (input.gstMode === 'igst') {
    const igstRate = input.igstRatePercent ?? 18;
    igstAmountPaise = Math.round((taxableAmountPaise * igstRate) / 100);
  }

  const totalTaxPaise = cgstAmountPaise + sgstAmountPaise + igstAmountPaise;
  const grandTotalPaise = taxableAmountPaise + totalTaxPaise;

  return {
    subtotalPaise,
    discountAmountPaise,
    voucherDiscountPaise,
    taxableAmountPaise,
    cgstAmountPaise,
    sgstAmountPaise,
    igstAmountPaise,
    totalTaxPaise,
    grandTotalPaise,
  };
}
