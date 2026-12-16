import { db } from '../db/database';

export type SequenceType = 'BILL' | 'REC' | 'VEN';

/**
 * Generates a unique year-based sequence number inside an active Dexie transaction.
 * Format: BSR/BILL/YYYY/0001 or BSR/REC/YYYY/0001
 */
export async function nextSequenceNumber(type: SequenceType, dateStr?: string): Promise<string> {
  const year = dateStr ? new Date(dateStr).getFullYear() : new Date().getFullYear();
  const safeYear = Number.isFinite(year) ? year : new Date().getFullYear();
  const key = `${type}_${safeYear}`;
  const prefix = `BSR/${type}/${safeYear}`;

  const existing = await db.sequences.get(key);
  const nextNum = existing ? existing.lastNumber + 1 : 1;

  await db.sequences.put({
    key,
    prefix,
    year: safeYear,
    lastNumber: nextNum,
    updatedAt: new Date().toISOString(),
  });

  const padded = String(nextNum).padStart(4, '0');
  return `${prefix}/${padded}`;
}
