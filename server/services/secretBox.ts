import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

// Encrypts provider secrets (e.g. Razorpay key_secret) at rest with AES-256-GCM.
// The key comes from SECRET_ENCRYPTION_KEY (any string; hashed to 32 bytes).
// Encryption fails closed: if no key is configured we refuse to store the secret in plaintext.
const PREFIX = 'enc:v1:';

function key(): Buffer {
    const raw = process.env.SECRET_ENCRYPTION_KEY || '';
    if (raw.length < 16)
        throw Object.assign(new Error('Server is missing SECRET_ENCRYPTION_KEY (16+ characters). Set it before saving payment credentials.'), { status: 503 });
    return createHash('sha256').update(raw).digest();
}

export function encryptSecret(plain: string): string {
    if (!plain) return '';
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return PREFIX + [iv, tag, data].map(part => part.toString('base64')).join(':');
}

export function decryptSecret(stored: string): string {
    if (!stored) return '';
    // Legacy rows written before encryption existed are returned unchanged.
    if (!stored.startsWith(PREFIX)) return stored;
    const [iv, tag, data] = stored.slice(PREFIX.length).split(':').map(part => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
