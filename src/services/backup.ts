import { z } from 'zod';
import { CURRENT_SCHEMA_VERSION, db } from '../db/database';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedBackupEnvelope,
} from '../lib/crypto';
import type { BackupMetadata, Bill } from '../types/models';

const BackupDataSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  app: z.literal('BS_ROCKS_CREATIONS_PWA'),
  data: z.object({
    participants: z.array(z.any()),
    vendors: z.array(z.any()).optional().default([]),
    bills: z.array(z.any()),
    bill_items: z.array(z.any()),
    payments: z.array(z.any()),
    receipts: z.array(z.any()),
    vouchers: z.array(z.any()),
    company_settings: z.array(z.any()),
    activity_logs: z.array(z.any()),
    bill_revisions: z.array(z.any()),
    receipt_revisions: z.array(z.any()),
    share_logs: z.array(z.any()),
    sequences: z.array(z.any()),
  }),
});

export type BackupPayload = z.infer<typeof BackupDataSchema>;

export interface BackupPreview {
  schemaVersion: number;
  exportedAt: string;
  counts: {
    participants: number;
    vendors: number;
    bills: number;
    payments: number;
    receipts: number;
    vouchers: number;
  };
  payload: BackupPayload;
}

/**
 * Exports all business records (excluding admin credentials/sessions) into an encrypted .bsbackup envelope.
 */
export async function createEncryptedBackup(password: string): Promise<{
  envelope: EncryptedBackupEnvelope;
  fileName: string;
  recordCount: number;
}> {
  if (!password || password.length < 6) {
    throw new Error('Backup password must be at least 6 characters.');
  }

  const [
    participants,
    vendors,
    bills,
    bill_items,
    payments,
    receipts,
    vouchers,
    company_settings,
    activity_logs,
    bill_revisions,
    receipt_revisions,
    share_logs,
    sequences,
  ] = await Promise.all([
    db.participants.toArray(),
    db.vendors.toArray(),
    db.bills.toArray(),
    db.bill_items.toArray(),
    db.payments.toArray(),
    db.receipts.toArray(),
    db.vouchers.toArray(),
    db.company_settings.toArray(),
    db.activity_logs.toArray(),
    db.bill_revisions.toArray(),
    db.receipt_revisions.toArray(),
    db.share_logs.toArray(),
    db.sequences.toArray(),
  ]);

  const now = new Date().toISOString();
  const payload: BackupPayload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: now,
    app: 'BS_ROCKS_CREATIONS_PWA',
    data: {
      participants,
      vendors,
      bills,
      bill_items,
      payments,
      receipts,
      vouchers,
      company_settings,
      activity_logs,
      bill_revisions,
      receipt_revisions,
      share_logs,
      sequences,
    },
  };

  const recordCount =
    participants.length +
    vendors.length +
    bills.length +
    payments.length +
    receipts.length +
    vouchers.length;

  const envelope = await encryptBackupPayload(JSON.stringify(payload), password);
  const stamp = now.slice(0, 10);
  const fileName = `bs-rocks-backup-${stamp}.bsbackup`;

  const meta: BackupMetadata = {
    id: crypto.randomUUID(),
    createdAt: now,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    recordCount,
    fileName,
    encrypted: true,
  };
  await db.backup_metadata.add(meta);

  return { envelope, fileName, recordCount };
}

/**
 * Decrypts and validates a .bsbackup file without modifying the database.
 */
export async function validateAndPreviewBackup(
  fileText: string,
  password: string
): Promise<BackupPreview> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(fileText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }

  const decryptedJson = await decryptBackupPayload(envelope, password);
  let parsed: unknown;
  try {
    parsed = JSON.parse(decryptedJson);
  } catch {
    throw new Error('Decrypted backup data is corrupted.');
  }

  const result = BackupDataSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error('Backup structure validation failed.');
  }

  const payload = result.data;
  if (payload.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Backup schema version (${payload.schemaVersion}) is newer than this app (${CURRENT_SCHEMA_VERSION}). Please update the app first.`
    );
  }

  // Validate referential integrity & unique numbers
  const participantIds = new Set(payload.data.participants.map((p: { id: string }) => p.id));
  const vendorIds = new Set((payload.data.vendors ?? []).map((v: { id: string }) => v.id));
  const billNumbers = new Set<string>();
  for (const b of payload.data.bills as Array<{
    id: string;
    billNumber: string;
    participantId: string;
    recipientType?: string;
    vendorId?: string | null;
  }>) {
    if (b.recipientType === 'VENDOR') {
      if (!b.vendorId || !vendorIds.has(b.vendorId)) {
        throw new Error(`Integrity check failed: Invoice ${b.billNumber} references missing vendor.`);
      }
    } else if (!participantIds.has(b.participantId)) {
      throw new Error(`Integrity check failed: Invoice ${b.billNumber} references missing participant.`);
    }
    if (billNumbers.has(b.billNumber)) {
      throw new Error(`Integrity check failed: Duplicate invoice number ${b.billNumber}.`);
    }
    billNumbers.add(b.billNumber);
  }

  const receiptNumbers = new Set<string>();
  for (const r of payload.data.receipts as Array<{ id: string; receiptNumber: string }>) {
    if (receiptNumbers.has(r.receiptNumber)) {
      throw new Error(`Integrity check failed: Duplicate receipt number ${r.receiptNumber}.`);
    }
    receiptNumbers.add(r.receiptNumber);
  }

  return {
    schemaVersion: payload.schemaVersion,
    exportedAt: payload.exportedAt,
    counts: {
      participants: payload.data.participants.length,
      vendors: (payload.data.vendors ?? []).length,
      bills: payload.data.bills.length,
      payments: payload.data.payments.length,
      receipts: payload.data.receipts.length,
      vouchers: payload.data.vouchers.length,
    },
    payload,
  };
}

/**
 * Atomically replaces local business records with validated backup data.
 */
export async function restoreFromValidatedBackup(payload: BackupPayload): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.participants,
      db.vendors,
      db.bills,
      db.bill_items,
      db.payments,
      db.receipts,
      db.vouchers,
      db.company_settings,
      db.activity_logs,
      db.bill_revisions,
      db.receipt_revisions,
      db.share_logs,
      db.sequences,
    ],
    async () => {
      await Promise.all([
        db.participants.clear(),
        db.vendors.clear(),
        db.bills.clear(),
        db.bill_items.clear(),
        db.payments.clear(),
        db.receipts.clear(),
        db.vouchers.clear(),
        db.company_settings.clear(),
        db.activity_logs.clear(),
        db.bill_revisions.clear(),
        db.receipt_revisions.clear(),
        db.share_logs.clear(),
        db.sequences.clear(),
      ]);

      const normalizedBills = payload.data.bills.map((b: Record<string, unknown>) => ({
        ...b,
        recipientType:
          b.recipientType ?? (b.participantType === 'academy' ? 'ACADEMY' : 'PARTICIPANT'),
        vendorId: b.vendorId ?? null,
      }));

      await Promise.all([
        db.participants.bulkAdd(payload.data.participants),
        db.vendors.bulkAdd(payload.data.vendors ?? []),
        db.bills.bulkAdd(normalizedBills as unknown as Bill[]),
        db.bill_items.bulkAdd(payload.data.bill_items),
        db.payments.bulkAdd(payload.data.payments),
        db.receipts.bulkAdd(payload.data.receipts),
        db.vouchers.bulkAdd(payload.data.vouchers),
        db.company_settings.bulkAdd(payload.data.company_settings),
        db.activity_logs.bulkAdd(payload.data.activity_logs),
        db.bill_revisions.bulkAdd(payload.data.bill_revisions),
        db.receipt_revisions.bulkAdd(payload.data.receipt_revisions),
        db.share_logs.bulkAdd(payload.data.share_logs),
        db.sequences.bulkAdd(payload.data.sequences),
      ]);

      await db.activity_logs.add({
        id: crypto.randomUUID(),
        action: 'RESTORE_BACKUP',
        entityType: 'system',
        summary: `Restored encrypted backup from ${payload.exportedAt.slice(0, 10)}`,
        createdAt: new Date().toISOString(),
      });
    }
  );
}
