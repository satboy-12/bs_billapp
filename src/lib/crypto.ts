/**
 * Web Crypto API utilities for:
 * 1. PBKDF2-SHA-256 password hashing (210,000 iterations)
 * 2. AES-256-GCM authenticated encryption for portable .bsbackup files
 */

export const PASSWORD_KDF_ITERATIONS = 210_000;
export const BACKUP_KDF_ITERATIONS = 250_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export async function hashPassword(
  password: string,
  saltBase64?: string,
  iterations = PASSWORD_KDF_ITERATIONS
): Promise<{ hash: string; salt: string; iterations: number }> {
  const salt = saltBase64 ? fromBase64(saltBase64) : generateRandomBytes(16);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hash: toBase64(new Uint8Array(derivedBits)),
    salt: toBase64(salt),
    iterations,
  };
}

export async function verifyPassword(
  password: string,
  expectedHash: string,
  saltBase64: string,
  iterations = PASSWORD_KDF_ITERATIONS
): Promise<boolean> {
  const { hash } = await hashPassword(password, saltBase64, iterations);
  // Constant-time comparison
  if (hash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedBackupEnvelope {
  magic: 'BSROCKS_BACKUP';
  formatVersion: 1;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA-256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
}

export async function encryptBackupPayload(
  plaintextJson: string,
  password: string
): Promise<EncryptedBackupEnvelope> {
  const salt = generateRandomBytes(16);
  const iv = generateRandomBytes(12);
  const key = await deriveAesKey(password, salt, BACKUP_KDF_ITERATIONS);
  const enc = new TextEncoder();

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(plaintextJson)
  );

  return {
    magic: 'BSROCKS_BACKUP',
    formatVersion: 1,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256',
    iterations: BACKUP_KDF_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encryptedBuffer)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  password: string
): Promise<string> {
  if (
    envelope.magic !== 'BSROCKS_BACKUP' ||
    envelope.formatVersion !== 1 ||
    envelope.algorithm !== 'AES-256-GCM'
  ) {
    throw new Error('Invalid backup file format or unsupported version.');
  }

  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const key = await deriveAesKey(password, salt, envelope.iterations || BACKUP_KDF_ITERATIONS);

  try {
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(decryptedBuffer);
  } catch {
    throw new Error('Decryption failed. Incorrect backup password or corrupted backup file.');
  }
}
