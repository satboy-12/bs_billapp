import { db } from '../db/database';
import { calculateInvoiceTotals } from '../lib/money';
import { nextSequenceNumber } from './sequences';
import type {
  Bill,
  BillItem,
  BillStatus,
  DiscountType,
  GstMode,
  Payment,
  PaymentMethod,
  Receipt,
  RecipientType,
} from '../types/models';

export interface CreateBillInput {
  recipientType?: RecipientType;
  participantId: string;
  vendorId?: string | null;
  billDate: string;
  dueDate: string;
  eventName: string;
  eventType?: string;
  eventDate?: string;
  venue?: string;
  items: Array<{ description: string; quantity: number; ratePaise: number }>;
  discountType: DiscountType;
  discountValue: number;
  voucherCode?: string;
  gstMode: GstMode;
  cgstRatePercent: number;
  sgstRatePercent: number;
  igstRatePercent: number;
  terms?: string;
  notes?: string;
}

export async function createBillTransactional(input: CreateBillInput): Promise<Bill> {
  if (!input.items || input.items.length === 0) {
    throw new Error('At least one line item is required.');
  }

  return db.transaction(
    'rw',
    [db.participants, db.vendors, db.bills, db.bill_items, db.vouchers, db.sequences, db.activity_logs, db.bill_revisions],
    async () => {
      let resolvedRecipientType: RecipientType = input.recipientType ?? 'PARTICIPANT';
      let resolvedParticipantId = '';
      let resolvedVendorId: string | null = null;
      let resolvedParticipantName = '';
      let resolvedParticipantType: 'individual' | 'academy' = 'individual';

      if (resolvedRecipientType === 'VENDOR') {
        if (!input.vendorId) {
          throw new Error('Please select a vendor.');
        }
        const vendor = await db.vendors.get(input.vendorId);
        if (!vendor) {
          throw new Error('Selected vendor not found.');
        }
        if (vendor.status !== 'active') {
          throw new Error('Cannot create invoice for an inactive vendor.');
        }
        resolvedVendorId = vendor.id;
        resolvedParticipantName = vendor.businessName;
      } else {
        const participant = await db.participants.get(input.participantId);
        if (!participant) {
          throw new Error('Selected participant not found.');
        }
        if (participant.status !== 'active') {
          throw new Error('Cannot create invoice for a deactivated participant.');
        }
        resolvedRecipientType =
          input.recipientType ?? (participant.type === 'academy' ? 'ACADEMY' : 'PARTICIPANT');
        resolvedParticipantId = participant.id;
        resolvedParticipantName = participant.name;
        resolvedParticipantType = participant.type;
      }

      let voucherId: string | undefined;
      let voucherCode: string | undefined;
      let voucherDiscountPaise = 0;

      const preTotals = calculateInvoiceTotals({
        items: input.items,
        discountType: input.discountType,
        discountValue: input.discountValue,
        voucherDiscountPaise: 0,
        gstMode: input.gstMode,
        cgstRatePercent: input.cgstRatePercent,
        sgstRatePercent: input.sgstRatePercent,
        igstRatePercent: input.igstRatePercent,
      });

      if (input.voucherCode && input.voucherCode.trim()) {
        const code = input.voucherCode.trim().toUpperCase();
        const voucher = await db.vouchers.where('code').equals(code).first();
        if (!voucher || !voucher.isActive) {
          throw new Error(`Voucher "${code}" is invalid or inactive.`);
        }
        const today = new Date().toISOString().slice(0, 10);
        if (voucher.validFrom && today < voucher.validFrom) {
          throw new Error(`Voucher "${code}" is not active yet.`);
        }
        if (voucher.validUntil && today > voucher.validUntil) {
          throw new Error(`Voucher "${code}" has expired.`);
        }
        if (voucher.usageLimit && voucher.usedCount >= voucher.usageLimit) {
          throw new Error(`Voucher "${code}" has reached its usage limit.`);
        }
        if (preTotals.subtotalPaise < voucher.minBillAmountPaise) {
          throw new Error(`Subtotal does not meet minimum amount for voucher "${code}".`);
        }

        const afterManual = Math.max(0, preTotals.subtotalPaise - preTotals.discountAmountPaise);
        if (voucher.discountType === 'fixed') {
          voucherDiscountPaise = Math.min(afterManual, voucher.discountValue);
        } else {
          voucherDiscountPaise = Math.round((afterManual * voucher.discountValue) / 100);
          if (voucher.maxDiscountPaise && voucher.maxDiscountPaise > 0) {
            voucherDiscountPaise = Math.min(voucherDiscountPaise, voucher.maxDiscountPaise);
          }
        }
        voucherId = voucher.id;
        voucherCode = voucher.code;

        await db.vouchers.update(voucher.id, {
          usedCount: voucher.usedCount + 1,
          updatedAt: new Date().toISOString(),
        });
      }

      const totals = calculateInvoiceTotals({
        items: input.items,
        discountType: input.discountType,
        discountValue: input.discountValue,
        voucherDiscountPaise,
        gstMode: input.gstMode,
        cgstRatePercent: input.cgstRatePercent,
        sgstRatePercent: input.sgstRatePercent,
        igstRatePercent: input.igstRatePercent,
      });

      const billNumber = await nextSequenceNumber('BILL', input.billDate);
      const now = new Date().toISOString();
      const billId = crypto.randomUUID();

      const bill: Bill = {
        id: billId,
        billNumber,
        recipientType: resolvedRecipientType,
        participantId: resolvedParticipantId,
        vendorId: resolvedVendorId,
        participantName: resolvedParticipantName,
        participantType: resolvedParticipantType,
        billDate: input.billDate,
        dueDate: input.dueDate,
        eventName: input.eventName.trim(),
        eventType: input.eventType?.trim(),
        eventDate: input.eventDate,
        venue: input.venue?.trim(),
        subtotalPaise: totals.subtotalPaise,
        discountType: input.discountType,
        discountValue: input.discountValue,
        discountAmountPaise: totals.discountAmountPaise,
        voucherId,
        voucherCode,
        voucherDiscountPaise: totals.voucherDiscountPaise,
        taxableAmountPaise: totals.taxableAmountPaise,
        gstMode: input.gstMode,
        cgstRateBps: Math.round(input.cgstRatePercent * 100),
        sgstRateBps: Math.round(input.sgstRatePercent * 100),
        igstRateBps: Math.round(input.igstRatePercent * 100),
        cgstAmountPaise: totals.cgstAmountPaise,
        sgstAmountPaise: totals.sgstAmountPaise,
        igstAmountPaise: totals.igstAmountPaise,
        totalTaxPaise: totals.totalTaxPaise,
        grandTotalPaise: totals.grandTotalPaise,
        paidAmountPaise: 0,
        balancePaise: totals.grandTotalPaise,
        status: totals.grandTotalPaise === 0 ? 'paid' : 'unpaid',
        terms: input.terms,
        notes: input.notes,
        revisionCount: 1,
        createdAt: now,
        updatedAt: now,
      };

      const billItems: BillItem[] = input.items.map((item, idx) => ({
        id: crypto.randomUUID(),
        billId,
        description: item.description.trim(),
        quantity: item.quantity,
        ratePaise: item.ratePaise,
        amountPaise: Math.round(item.quantity * item.ratePaise),
        sortOrder: idx,
      }));

      await db.bills.add(bill);
      await db.bill_items.bulkAdd(billItems);

      await db.bill_revisions.add({
        id: crypto.randomUUID(),
        billId,
        revisionNumber: 1,
        snapshotJson: JSON.stringify({ bill, items: billItems }),
        reason: 'Initial invoice creation',
        createdAt: now,
      });

      await db.activity_logs.add({
        id: crypto.randomUUID(),
        action: 'CREATE_BILL',
        entityType: 'bill',
        entityId: billId,
        summary: `Created invoice ${billNumber} for ${resolvedParticipantName}`,
        createdAt: now,
      });

      return bill;
    }
  );
}

export interface RecordPaymentInput {
  billId: string;
  paymentDate: string;
  amountPaise: number;
  method: PaymentMethod;
  referenceNumber?: string;
  notes?: string;
  idempotencyKey?: string;
}

/**
 * Atomically:
 * 1. Validate current invoice balance & prevent duplicate submissions
 * 2. Create payment
 * 3. Update invoice paid amount, outstanding balance, and status
 * 4. Generate unique receipt number
 * 5. Create receipt
 * 6. Record activity & receipt revision
 */
export async function recordPaymentTransactional(
  input: RecordPaymentInput
): Promise<{ payment: Payment; receipt: Receipt; updatedBill: Bill }> {
  if (!Number.isFinite(input.amountPaise) || input.amountPaise <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  if ((input.method === 'upi' || input.method === 'cheque') && !input.referenceNumber?.trim()) {
    throw new Error(`Reference number is required for ${input.method.toUpperCase()} payments.`);
  }

  const idempotencyKey = input.idempotencyKey || crypto.randomUUID();

  return db.transaction(
    'rw',
    [db.bills, db.payments, db.receipts, db.sequences, db.activity_logs, db.receipt_revisions],
    async () => {
      const duplicate = await db.payments.where('idempotencyKey').equals(idempotencyKey).first();
      if (duplicate) {
        throw new Error('Duplicate payment submission detected.');
      }

      const bill = await db.bills.get(input.billId);
      if (!bill) {
        throw new Error('Invoice not found.');
      }
      if (bill.status === 'cancelled') {
        throw new Error('Cannot record payment for a cancelled invoice.');
      }
      if (bill.balancePaise <= 0) {
        throw new Error('This invoice is already fully paid.');
      }
      if (input.amountPaise > bill.balancePaise) {
        throw new Error('Payment amount exceeds the current outstanding balance.');
      }

      const previousBalancePaise = bill.balancePaise;
      const newPaidAmountPaise = bill.paidAmountPaise + input.amountPaise;
      const remainingBalancePaise = bill.grandTotalPaise - newPaidAmountPaise;
      const newStatus: BillStatus = remainingBalancePaise <= 0 ? 'paid' : 'partial';

      const receiptNumber = await nextSequenceNumber('REC', input.paymentDate);
      const now = new Date().toISOString();
      const paymentId = crypto.randomUUID();
      const receiptId = crypto.randomUUID();

      const payment: Payment = {
        id: paymentId,
        billId: bill.id,
        billNumber: bill.billNumber,
        participantId: bill.participantId,
        participantName: bill.participantName,
        paymentDate: input.paymentDate,
        amountPaise: input.amountPaise,
        method: input.method,
        referenceNumber: input.referenceNumber?.trim(),
        notes: input.notes?.trim(),
        receiptId,
        receiptNumber,
        idempotencyKey,
        createdAt: now,
      };

      const receipt: Receipt = {
        id: receiptId,
        receiptNumber,
        paymentId,
        billId: bill.id,
        billNumber: bill.billNumber,
        participantId: bill.participantId,
        participantName: bill.participantName,
        amountReceivedPaise: input.amountPaise,
        previousBalancePaise,
        remainingBalancePaise,
        paymentDate: input.paymentDate,
        paymentMethod: input.method,
        transactionReference: input.referenceNumber?.trim(),
        issueDate: now.slice(0, 10),
        notes: input.notes?.trim(),
        revisionCount: 1,
        createdAt: now,
      };

      const updatedBill: Bill = {
        ...bill,
        paidAmountPaise: newPaidAmountPaise,
        balancePaise: remainingBalancePaise,
        status: newStatus,
        updatedAt: now,
      };

      await db.payments.add(payment);
      await db.receipts.add(receipt);
      await db.bills.put(updatedBill);

      await db.receipt_revisions.add({
        id: crypto.randomUUID(),
        receiptId,
        revisionNumber: 1,
        snapshotJson: JSON.stringify(receipt),
        reason: 'Initial receipt creation',
        createdAt: now,
      });

      await db.activity_logs.add({
        id: crypto.randomUUID(),
        action: 'RECORD_PAYMENT',
        entityType: 'payment',
        entityId: paymentId,
        summary: `Recorded ${input.method.toUpperCase()} payment for ${bill.billNumber} (${receiptNumber})`,
        createdAt: now,
      });

      return { payment, receipt, updatedBill };
    }
  );
}
