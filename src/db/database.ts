import Dexie, { type Table } from 'dexie';
import type {
  Profile,
  Participant,
  Vendor,
  Bill,
  BillItem,
  Payment,
  Receipt,
  Voucher,
  CompanySettings,
  ActivityLog,
  BillRevision,
  ReceiptRevision,
  ShareLog,
  Sequence,
  BackupMetadata,
} from '../types/models';

export const CURRENT_SCHEMA_VERSION = 3;

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  id: 'default',
  companyName: 'BS ROCKS CREATIONS',
  tagline: 'EVERYTHING IS POSSIBLE',
  address: 'NO.15, U.R.NAGAR, PADI, CHENNAI-600050',
  email: 'bsrocksevents@gmail.com',
  website: 'www.bsrocksevents.com',
  phone1: '+91 6382632577',
  phone2: '+91 7092666692',
  gstin: '',
  defaultCgstRate: 9,
  defaultSgstRate: 9,
  defaultIgstRate: 18,
  defaultTerms:
    '1. Payment is due on or before the due date.\n2. Please quote the Invoice Number on all payments.\n3. Cheques are subject to realization.',
  invoiceFooter: 'Thank you for your business with BS ROCKS CREATIONS!',
  receiptFooter: 'This is a computer-generated receipt from BS ROCKS CREATIONS.',
  authorizedSignatory: 'Authorized Signatory',
  logoDataUrl: '',
  backupReminderDays: 7,
  updatedAt: new Date().toISOString(),
};

export class BsRocksDatabase extends Dexie {
  profiles!: Table<Profile, string>;
  participants!: Table<Participant, string>;
  vendors!: Table<Vendor, string>;
  bills!: Table<Bill, string>;
  bill_items!: Table<BillItem, string>;
  payments!: Table<Payment, string>;
  receipts!: Table<Receipt, string>;
  vouchers!: Table<Voucher, string>;
  company_settings!: Table<CompanySettings, string>;
  activity_logs!: Table<ActivityLog, string>;
  bill_revisions!: Table<BillRevision, string>;
  receipt_revisions!: Table<ReceiptRevision, string>;
  share_logs!: Table<ShareLog, string>;
  sequences!: Table<Sequence, string>;
  backup_metadata!: Table<BackupMetadata, string>;

  constructor(name = 'BsRocksCreationsDB') {
    super(name);

    this.version(1).stores({
      profiles: 'id, username',
      participants: 'id, type, status, name, phone, createdAt',
      bills: 'id, &billNumber, participantId, status, billDate, dueDate, createdAt',
      bill_items: 'id, billId, sortOrder',
      payments: 'id, billId, participantId, &idempotencyKey, paymentDate, createdAt',
      receipts: 'id, &receiptNumber, paymentId, billId, participantId, issueDate, createdAt',
      vouchers: 'id, &code, isActive, validUntil',
      company_settings: 'id',
      activity_logs: 'id, action, entityType, entityId, createdAt',
      bill_revisions: 'id, billId, revisionNumber, createdAt',
      receipt_revisions: 'id, receiptId, revisionNumber, createdAt',
      share_logs: 'id, entityType, entityId, createdAt',
      sequences: 'key, prefix, year',
      backup_metadata: 'id, createdAt',
    });

    this.version(2)
      .stores({
        profiles: 'id, username',
        participants: 'id, type, status, name, phone, createdAt',
        bills: 'id, &billNumber, participantId, status, billDate, dueDate, createdAt',
        bill_items: 'id, billId, sortOrder',
        payments: 'id, billId, participantId, &idempotencyKey, paymentDate, createdAt',
        receipts: 'id, &receiptNumber, paymentId, billId, participantId, issueDate, createdAt',
        vouchers: 'id, &code, isActive, validUntil',
        company_settings: 'id',
        activity_logs: 'id, action, entityType, entityId, createdAt',
        bill_revisions: 'id, billId, revisionNumber, createdAt',
        receipt_revisions: 'id, receiptId, revisionNumber, createdAt',
        share_logs: 'id, entityType, entityId, createdAt',
        sequences: 'key, prefix, year',
        backup_metadata: 'id, createdAt',
      })
      .upgrade(async (tx) => {
        const settings = await tx.table('company_settings').get('default');
        if (settings && typeof settings.backupReminderDays !== 'number') {
          await tx.table('company_settings').update('default', {
            backupReminderDays: 7,
            updatedAt: new Date().toISOString(),
          });
        }
      });

    this.version(3)
      .stores({
        profiles: 'id, username',
        participants: 'id, type, status, name, phone, createdAt',
        vendors: 'id, &vendorCode, businessName, phone, status, category, createdAt',
        bills: 'id, &billNumber, recipientType, participantId, vendorId, status, billDate, dueDate, createdAt',
        bill_items: 'id, billId, sortOrder',
        payments: 'id, billId, participantId, &idempotencyKey, paymentDate, createdAt',
        receipts: 'id, &receiptNumber, paymentId, billId, participantId, issueDate, createdAt',
        vouchers: 'id, &code, isActive, validUntil',
        company_settings: 'id',
        activity_logs: 'id, action, entityType, entityId, createdAt',
        bill_revisions: 'id, billId, revisionNumber, createdAt',
        receipt_revisions: 'id, receiptId, revisionNumber, createdAt',
        share_logs: 'id, entityType, entityId, createdAt',
        sequences: 'key, prefix, year',
        backup_metadata: 'id, createdAt',
      })
      .upgrade(async (tx) => {
        const billsTable = tx.table('bills');
        await billsTable.toCollection().modify((bill: Bill) => {
          if (!bill.recipientType) {
            bill.recipientType = bill.participantType === 'academy' ? 'ACADEMY' : 'PARTICIPANT';
          }
          if (bill.vendorId === undefined) {
            bill.vendorId = null;
          }
        });
      });
  }
}

export const db = new BsRocksDatabase();

export async function ensureDefaultSettings(): Promise<CompanySettings> {
  const existing = await db.company_settings.get('default');
  if (existing) return existing;
  const fresh = { ...DEFAULT_COMPANY_SETTINGS, updatedAt: new Date().toISOString() };
  await db.company_settings.put(fresh);
  return fresh;
}
