import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SEAL_PREFIX = "enc:v1:";

function secretKeyPath(dataDir: string): string {
  return join(dataDir, "secret.key");
}

function readExistingKey(path: string): Buffer {
  const existing = readFileSync(path);
  if (existing.length !== KEY_LENGTH) {
    throw new Error(
      `Invalid master secret key length at ${path}: expected ${String(KEY_LENGTH)} bytes, got ${String(existing.length)}.`,
    );
  }
  return existing;
}

export function loadSecretKey(dataDir: string): Buffer {
  const path = secretKeyPath(dataDir);
  if (existsSync(path)) return readExistingKey(path);
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const key = randomBytes(KEY_LENGTH);
  try {
    const fd = openSync(path, "wx", 0o600);
    try {
      writeSync(fd, key);
    } finally {
      closeSync(fd);
    }
    try {
      chmodSync(path, 0o600);
    } catch {
      void 0;
    }
    return key;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "EEXIST"
    ) {
      return readExistingKey(path);
    }
    throw error;
  }
}

export function isSealedText(value: string): boolean {
  return value.startsWith(SEAL_PREFIX);
}

export function sealText(key: Buffer, plaintext: string): string {
  if (!plaintext) return "";
  if (isSealedText(plaintext)) return plaintext;
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const packed = Buffer.concat([iv, cipher.getAuthTag(), body]);
  return `${SEAL_PREFIX}${packed.toString("base64")}`;
}

export function unsealText(key: Buffer, stored: string): string {
  if (!stored) return "";
  if (!isSealedText(stored)) return stored;
  try {
    const packed = Buffer.from(stored.slice(SEAL_PREFIX.length), "base64");
    if (packed.length < IV_LENGTH + TAG_LENGTH) return "";
    const iv = packed.subarray(0, IV_LENGTH);
    const tag = packed.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = packed.subarray(IV_LENGTH + TAG_LENGTH);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}
