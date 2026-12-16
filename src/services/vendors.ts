import { db } from '../db/database';
import type { Vendor, VendorStatus } from '../types/models';
import { nextSequenceNumber } from './sequences';

async function logVendorActivity(action: string, entityId: string, summary: string): Promise<void> {
  await db.activity_logs.add({
    id: crypto.randomUUID(),
    action,
    entityType: 'vendor',
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
}

export interface VendorInput {
  businessName: string;
  contactPerson?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  gstin?: string;
  category?: string;
  notes?: string;
  status?: VendorStatus;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function findDuplicateVendor(
  input: { businessName: string; phone: string; gstin?: string },
  excludeId?: string
): Promise<Vendor | null> {
  const allVendors = await db.vendors.toArray();
  const targetPhone = normalizePhone(input.phone);
  const targetName = normalizeName(input.businessName);
  const targetGstin = input.gstin?.trim().toUpperCase();

  for (const v of allVendors) {
    if (excludeId && v.id === excludeId) continue;
    if (targetPhone && normalizePhone(v.phone) === targetPhone) {
      return v;
    }
    if (targetGstin && v.gstin && v.gstin.trim().toUpperCase() === targetGstin) {
      return v;
    }
    if (targetName && normalizeName(v.businessName) === targetName) {
      return v;
    }
  }
  return null;
}

export async function createVendor(input: VendorInput): Promise<Vendor> {
  const businessName = input.businessName.trim();
  const phone = input.phone.trim();
  if (!businessName) throw new Error('Business / Vendor Name is required.');
  if (!phone) throw new Error('Mobile Number is required.');

  const duplicate = await findDuplicateVendor({
    businessName,
    phone,
    gstin: input.gstin,
  });
  if (duplicate) {
    throw new Error(
      `Duplicate vendor detected: "${duplicate.businessName}" (${duplicate.vendorCode}, ${duplicate.phone}) already exists.`
    );
  }

  const now = new Date().toISOString();
  return db.transaction('rw', [db.vendors, db.sequences, db.activity_logs], async () => {
    const vendorCode = await nextSequenceNumber('VEN', now);
    const vendor: Vendor = {
      id: crypto.randomUUID(),
      vendorCode,
      businessName,
      contactPerson: input.contactPerson?.trim() || '',
      phone,
      whatsapp: input.whatsapp?.trim() || '',
      email: input.email?.trim() || '',
      address: input.address?.trim() || '',
      gstin: input.gstin?.trim().toUpperCase() || '',
      category: input.category?.trim() || '',
      notes: input.notes?.trim() || '',
      status: input.status ?? 'active',
      createdAt: now,
      updatedAt: now,
    };

    await db.vendors.add(vendor);
    await logVendorActivity('VENDOR_CREATED', vendor.id, `Created vendor ${vendor.businessName} (${vendor.vendorCode})`);
    return vendor;
  });
}

export async function updateVendor(id: string, input: VendorInput): Promise<Vendor> {
  const existing = await db.vendors.get(id);
  if (!existing) throw new Error('Vendor not found.');

  const businessName = input.businessName.trim();
  const phone = input.phone.trim();
  if (!businessName) throw new Error('Business / Vendor Name is required.');
  if (!phone) throw new Error('Mobile Number is required.');

  const duplicate = await findDuplicateVendor(
    { businessName, phone, gstin: input.gstin },
    id
  );
  if (duplicate) {
    throw new Error(
      `Duplicate vendor detected: "${duplicate.businessName}" (${duplicate.vendorCode}, ${duplicate.phone}) already exists.`
    );
  }

  const now = new Date().toISOString();
  const updated: Vendor = {
    ...existing,
    businessName,
    contactPerson: input.contactPerson?.trim() || '',
    phone,
    whatsapp: input.whatsapp?.trim() || '',
    email: input.email?.trim() || '',
    address: input.address?.trim() || '',
    gstin: input.gstin?.trim().toUpperCase() || '',
    category: input.category?.trim() || '',
    notes: input.notes?.trim() || '',
    status: input.status ?? existing.status,
    updatedAt: now,
  };

  await db.transaction('rw', [db.vendors, db.activity_logs], async () => {
    await db.vendors.put(updated);
    await logVendorActivity('VENDOR_UPDATED', updated.id, `Updated vendor ${updated.businessName} (${updated.vendorCode})`);
  });

  return updated;
}

export async function setVendorStatus(id: string, status: VendorStatus): Promise<Vendor> {
  const existing = await db.vendors.get(id);
  if (!existing) throw new Error('Vendor not found.');

  const updated: Vendor = {
    ...existing,
    status,
    updatedAt: new Date().toISOString(),
  };

  await db.transaction('rw', [db.vendors, db.activity_logs], async () => {
    await db.vendors.put(updated);
    await logVendorActivity(
      status === 'active' ? 'VENDOR_ACTIVATED' : 'VENDOR_DEACTIVATED',
      updated.id,
      `${status === 'active' ? 'Activated' : 'Deactivated'} vendor ${updated.businessName}`
    );
  });

  return updated;
}

export async function deleteVendor(id: string): Promise<void> {
  const linkedBills = await db.bills.where('vendorId').equals(id).count();
  if (linkedBills > 0) {
    throw new Error(
      'Cannot delete a vendor linked to existing invoices. Mark the vendor as Inactive instead.'
    );
  }
  const existing = await db.vendors.get(id);
  if (!existing) return;

  await db.transaction('rw', [db.vendors, db.activity_logs], async () => {
    await db.vendors.delete(id);
    await logVendorActivity('VENDOR_DELETED', id, `Deleted vendor ${existing.businessName}`);
  });
}
