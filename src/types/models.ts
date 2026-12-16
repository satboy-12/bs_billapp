export type ParticipantType = 'individual' | 'academy';
export type ParticipantStatus = 'active' | 'deactivated';
export type VendorStatus = 'active' | 'inactive';
export type RecipientType = 'PARTICIPANT' | 'ACADEMY' | 'VENDOR';

export type GstMode = 'none' | 'cgst_sgst' | 'igst';
export type DiscountType = 'none' | 'fixed' | 'percentage';
export type BillStatus = 'unpaid' | 'partial' | 'paid' | 'cancelled';
export type PaymentMethod = 'cash' | 'upi' | 'cheque' | 'other';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  kdfIterations: number;
  recoveryHint: string;
  recoveryCodeHash?: string;
  recoveryCodeSalt?: string;
  inactivityTimeoutMinutes: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface Participant {
  id: string;
  type: ParticipantType;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  notes?: string;
  status: ParticipantStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: string;
  vendorCode: string;
  businessName: string;
  contactPerson?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  gstin?: string;
  category?: string;
  notes?: string;
  status: VendorStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Bill {
  id: string;
  billNumber: string;
  recipientType: RecipientType;
  participantId: string;
  vendorId?: string | null;
  participantName: string;
  participantType: ParticipantType;
  billDate: string;
  dueDate: string;
  eventName: string;
  eventType?: string;
  eventDate?: string;
  venue?: string;
  subtotalPaise: number;
  discountType: DiscountType;
  discountValue: number; // paise if fixed, basis points or percentage * 100 if percentage
  discountAmountPaise: number;
  voucherId?: string;
  voucherCode?: string;
  voucherDiscountPaise: number;
  taxableAmountPaise: number;
  gstMode: GstMode;
  cgstRateBps: number; // 900 = 9%
  sgstRateBps: number; // 900 = 9%
  igstRateBps: number; // 1800 = 18%
  cgstAmountPaise: number;
  sgstAmountPaise: number;
  igstAmountPaise: number;
  totalTaxPaise: number;
  grandTotalPaise: number;
  paidAmountPaise: number;
  balancePaise: number;
  status: BillStatus;
  terms?: string;
  notes?: string;
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BillItem {
  id: string;
  billId: string;
  description: string;
  quantity: number;
  ratePaise: number;
  amountPaise: number;
  sortOrder: number;
}

export interface Payment {
  id: string;
  billId: string;
  billNumber: string;
  participantId: string;
  participantName: string;
  paymentDate: string;
  amountPaise: number;
  method: PaymentMethod;
  referenceNumber?: string;
  notes?: string;
  receiptId: string;
  receiptNumber: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  paymentId: string;
  billId: string;
  billNumber: string;
  participantId: string;
  participantName: string;
  amountReceivedPaise: number;
  previousBalancePaise: number;
  remainingBalancePaise: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  issueDate: string;
  notes?: string;
  revisionCount: number;
  createdAt: string;
}

export interface Voucher {
  id: string;
  code: string;
  description?: string;
  discountType: 'fixed' | 'percentage';
  discountValue: number; // paise if fixed, percentage (e.g. 10 for 10%) if percentage
  minBillAmountPaise: number;
  maxDiscountPaise?: number;
  usageLimit?: number;
  usedCount: number;
  validFrom?: string;
  validUntil?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CompanySettings {
  id: string; // 'default'
  companyName: string;
  tagline: string;
  address: string;
  email: string;
  website: string;
  phone1: string;
  phone2: string;
  gstin: string;
  defaultCgstRate: number; // e.g., 9
  defaultSgstRate: number; // e.g., 9
  defaultIgstRate: number; // e.g., 18
  defaultTerms: string;
  invoiceFooter: string;
  receiptFooter: string;
  authorizedSignatory: string;
  logoDataUrl?: string; // custom uploaded logo; if empty, uses /brand/bs-logo.jpg
  backupReminderDays: number;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  details?: string;
  createdAt: string;
}

export interface BillRevision {
  id: string;
  billId: string;
  revisionNumber: number;
  snapshotJson: string;
  reason: string;
  createdAt: string;
}

export interface ReceiptRevision {
  id: string;
  receiptId: string;
  revisionNumber: number;
  snapshotJson: string;
  reason: string;
  createdAt: string;
}

export interface ShareLog {
  id: string;
  entityType: 'bill' | 'receipt';
  entityId: string;
  channel: 'pdf_download' | 'print' | 'web_share';
  createdAt: string;
}

export interface Sequence {
  key: string; // e.g., 'BILL_2026' or 'REC_2026'
  prefix: string;
  year: number;
  lastNumber: number;
  updatedAt: string;
}

export interface BackupMetadata {
  id: string;
  createdAt: string;
  schemaVersion: number;
  recordCount: number;
  fileName: string;
  encrypted: boolean;
  notes?: string;
}
