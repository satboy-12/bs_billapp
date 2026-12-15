import { db } from '../db/database';
import { hashPassword, verifyPassword } from '../lib/crypto';
import type { Profile } from '../types/models';

export async function hasAdminProfile(): Promise<boolean> {
  const count = await db.profiles.count();
  return count > 0;
}

export async function getAdminProfile(): Promise<Profile | undefined> {
  return db.profiles.toCollection().first();
}

export interface SetupAdminInput {
  username: string;
  displayName: string;
  password: string;
  recoveryHint: string;
  recoveryCode: string;
  inactivityTimeoutMinutes?: number;
}

export async function setupAdminAccount(input: SetupAdminInput): Promise<Profile> {
  const existingCount = await db.profiles.count();
  if (existingCount > 0) {
    throw new Error('Admin account already exists. Public registration is disabled.');
  }

  const pw = await hashPassword(input.password);
  const rc = await hashPassword(input.recoveryCode.trim());
  const now = new Date().toISOString();

  const profile: Profile = {
    id: 'admin',
    username: input.username.trim().toLowerCase(),
    displayName: input.displayName.trim(),
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    kdfIterations: pw.iterations,
    recoveryHint: input.recoveryHint.trim(),
    recoveryCodeHash: rc.hash,
    recoveryCodeSalt: rc.salt,
    inactivityTimeoutMinutes: input.inactivityTimeoutMinutes ?? 15,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await db.profiles.add(profile);
  await db.activity_logs.add({
    id: crypto.randomUUID(),
    action: 'ADMIN_SETUP',
    entityType: 'profile',
    entityId: profile.id,
    summary: `Initialized local admin account (${profile.username})`,
    createdAt: now,
  });

  return profile;
}

export async function authenticateAdmin(username: string, password: string): Promise<Profile> {
  const profile = await db.profiles.where('username').equals(username.trim().toLowerCase()).first();
  if (!profile) {
    throw new Error('Invalid username or password.');
  }

  const valid = await verifyPassword(
    password,
    profile.passwordHash,
    profile.passwordSalt,
    profile.kdfIterations
  );
  if (!valid) {
    throw new Error('Invalid username or password.');
  }

  const now = new Date().toISOString();
  await db.profiles.update(profile.id, { lastLoginAt: now });
  return { ...profile, lastLoginAt: now };
}

export async function verifyAdminPasswordOnly(password: string): Promise<boolean> {
  const profile = await getAdminProfile();
  if (!profile) return false;
  return verifyPassword(password, profile.passwordHash, profile.passwordSalt, profile.kdfIterations);
}

export async function changeAdminPassword(currentPassword: string, newPassword: string): Promise<void> {
  const profile = await getAdminProfile();
  if (!profile) throw new Error('Admin profile not found.');

  const valid = await verifyPassword(
    currentPassword,
    profile.passwordHash,
    profile.passwordSalt,
    profile.kdfIterations
  );
  if (!valid) {
    throw new Error('Current password is incorrect.');
  }

  const pw = await hashPassword(newPassword);
  const now = new Date().toISOString();
  await db.profiles.update(profile.id, {
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    kdfIterations: pw.iterations,
    updatedAt: now,
  });

  await db.activity_logs.add({
    id: crypto.randomUUID(),
    action: 'PASSWORD_CHANGE',
    entityType: 'profile',
    entityId: profile.id,
    summary: 'Admin password changed',
    createdAt: now,
  });
}

export async function recoverAdminPasswordWithCode(
  recoveryCode: string,
  newPassword: string
): Promise<void> {
  const profile = await getAdminProfile();
  if (!profile || !profile.recoveryCodeHash || !profile.recoveryCodeSalt) {
    throw new Error('Recovery is not configured for this local account.');
  }

  const valid = await verifyPassword(
    recoveryCode.trim(),
    profile.recoveryCodeHash,
    profile.recoveryCodeSalt,
    profile.kdfIterations
  );
  if (!valid) {
    throw new Error('Invalid recovery code.');
  }

  const pw = await hashPassword(newPassword);
  const now = new Date().toISOString();
  await db.profiles.update(profile.id, {
    passwordHash: pw.hash,
    passwordSalt: pw.salt,
    kdfIterations: pw.iterations,
    updatedAt: now,
  });

  await db.activity_logs.add({
    id: crypto.randomUUID(),
    action: 'PASSWORD_RECOVERY',
    entityType: 'profile',
    entityId: profile.id,
    summary: 'Admin password reset using local recovery code',
    createdAt: now,
  });
}
