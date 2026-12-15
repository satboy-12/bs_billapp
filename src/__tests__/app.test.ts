import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, ensureDefaultSettings } from '../db/database';
import {
  calculateInvoiceTotals,
  paiseToIndianWords,
  rupeesToPaise,
} from '../lib/money';
import {
  createBillTransactional,
  recordPaymentTransactional,
} from '../services/billing';
import {
  createEncryptedBackup,
  restoreFromValidatedBackup,
  validateAndPreviewBackup,
} from '../services/backup';
import { setupAdminAccount, authenticateAdmin } from '../services/auth';

describe('BS ROCKS CREATIONS — Core Financial, DB & Security Tests', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await ensureDefaultSettings();
  });

  it('computes integer-paise invoice totals accurately across GST modes and discounts', () => {
    const cgstSgst = calculateInvoiceTotals({
      items: [{ quantity: 2, ratePaise: rupeesToPaise(1000) }],
      discountType: 'percentage',
      discountValue: 10,
      gstMode: 'cgst_sgst',
      cgstRatePercent: 9,
      sgstRatePercent: 9,
    });
    expect(cgstSgst.subtotalPaise).toBe(200000);
    expect(cgstSgst.discountAmountPaise).toBe(20000);
    expect(cgstSgst.taxableAmountPaise).toBe(180000);
    expect(cgstSgst.cgstAmountPaise).toBe(16200);
    expect(cgstSgst.sgstAmountPaise).toBe(16200);
    expect(cgstSgst.grandTotalPaise).toBe(212400);

    const igst = calculateInvoiceTotals({
      items: [{ quantity: 1, ratePaise: rupeesToPaise(5000) }],
      discountType: 'fixed',
      discountValue: rupeesToPaise(500),
      gstMode: 'igst',
      igstRatePercent: 18,
    });
    expect(igst.taxableAmountPaise).toBe(450000);
    expect(igst.igstAmountPaise).toBe(81000);
    expect(igst.grandTotalPaise).toBe(531000);
  });

  it('converts paise to Indian currency words', () => {
    expect(paiseToIndianWords(125050)).toBe(
      'One Thousand Two Hundred Fifty Rupees and Fifty Paise Only'
    );
  });

  it('handles local admin setup and password verification without plaintext storage', async () => {
    const profile = await setupAdminAccount({
      username: 'admin',
      displayName: 'BS Admin',
      password: 'StrongPassword123',
      recoveryHint: 'Year',
      recoveryCode: 'BSR-REC-99',
    });
    expect(profile.passwordHash).not.toBe('StrongPassword123');
    const authed = await authenticateAdmin('admin', 'StrongPassword123');
    expect(authed.username).toBe('admin');
    await expect(authenticateAdmin('admin', 'WrongPass')).rejects.toThrow();
  });

  it('creates invoices, applies vouchers, records partial/full payments atomically, and rejects overpayment', async () => {
    const now = new Date().toISOString();
    const participantId = crypto.randomUUID();
    await db.participants.add({
      id: participantId,
      type: 'academy',
      name: 'Chennai Dance Academy',
      phone: '9876543210',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    await db.vouchers.add({
      id: crypto.randomUUID(),
      code: 'BSR100',
      discountType: 'fixed',
      discountValue: rupeesToPaise(100),
      minBillAmountPaise: rupeesToPaise(500),
      usedCount: 0,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const bill = await createBillTransactional({
      participantId,
      billDate: '2026-12-15',
      dueDate: '2026-12-30',
      eventName: 'Annual Showcase',
      items: [{ description: 'Stage & Sound', quantity: 1, ratePaise: rupeesToPaise(1100) }],
      discountType: 'none',
      discountValue: 0,
      voucherCode: 'BSR100',
      gstMode: 'none',
      cgstRatePercent: 9,
      sgstRatePercent: 9,
      igstRatePercent: 18,
    });

    expect(bill.billNumber).toBe('BSR/BILL/2026/0001');
    expect(bill.grandTotalPaise).toBe(rupeesToPaise(1000));

    // Partial payment
    const p1 = await recordPaymentTransactional({
      billId: bill.id,
      paymentDate: '2026-12-15',
      amountPaise: rupeesToPaise(400),
      method: 'upi',
      referenceNumber: 'UPI12345',
      idempotencyKey: 'key-1',
    });
    expect(p1.receipt.receiptNumber).toBe('BSR/REC/2026/0001');
    expect(p1.updatedBill.status).toBe('partial');
    expect(p1.updatedBill.balancePaise).toBe(rupeesToPaise(600));

    // Duplicate submission rejected
    await expect(
      recordPaymentTransactional({
        billId: bill.id,
        paymentDate: '2026-12-15',
        amountPaise: rupeesToPaise(100),
        method: 'cash',
        idempotencyKey: 'key-1',
      })
    ).rejects.toThrow(/Duplicate/);

    // Overpayment rejected
    await expect(
      recordPaymentTransactional({
        billId: bill.id,
        paymentDate: '2026-12-15',
        amountPaise: rupeesToPaise(700),
        method: 'cash',
      })
    ).rejects.toThrow(/exceeds/);

    // Full remaining payment
    const p2 = await recordPaymentTransactional({
      billId: bill.id,
      paymentDate: '2026-12-15',
      amountPaise: rupeesToPaise(600),
      method: 'cash',
    });
    expect(p2.receipt.receiptNumber).toBe('BSR/REC/2026/0002');
    expect(p2.updatedBill.status).toBe('paid');
    expect(p2.updatedBill.balancePaise).toBe(0);
  });

  it('encrypts, validates, rejects wrong password/corrupted backup, and restores cleanly', async () => {
    const now = new Date().toISOString();
    await db.participants.add({
      id: 'p1',
      type: 'individual',
      name: 'Karthik',
      phone: '9999999999',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    const { envelope } = await createEncryptedBackup('BackupSecret99');
    const fileText = JSON.stringify(envelope);

    // Wrong password rejected
    await expect(validateAndPreviewBackup(fileText, 'WrongPassword')).rejects.toThrow();

    // Corrupted backup rejected
    const corrupted = JSON.stringify({ ...envelope, ciphertext: 'AAAA' });
    await expect(validateAndPreviewBackup(corrupted, 'BackupSecret99')).rejects.toThrow();

    // Valid restore
    const preview = await validateAndPreviewBackup(fileText, 'BackupSecret99');
    expect(preview.counts.participants).toBe(1);

    await db.participants.clear();
    expect(await db.participants.count()).toBe(0);

    await restoreFromValidatedBackup(preview.payload);
    expect(await db.participants.count()).toBe(1);
  });
});
