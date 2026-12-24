import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

function getEncryptionKey(): Buffer {
  const secret = process.env.TOKEN_ENCRYPTION_KEY;
  if (!secret || secret.trim().length < 16) {
    throw new Error('Missing or weak TOKEN_ENCRYPTION_KEY environment variable (must be a dedicated secret, min 16 chars)');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypt a sensitive token (e.g. Facebook access token) using AES-256-GCM.
 */
export function encryptToken(plainText: string): string {
  if (!plainText || plainText.startsWith(PREFIX)) return plainText;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt a token encrypted by encryptToken.
 * Backward-compatible: returns plaintext tokens as-is if they lack the enc:v1: prefix.
 */
export function decryptToken(cipherText: string): string {
  if (!cipherText || !cipherText.startsWith(PREFIX)) return cipherText;

  const payload = cipherText.slice(PREFIX.length);
  const [ivHex, authTagHex, encryptedHex] = payload.split(':');
  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new Error('Invalid encrypted token format');
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}
