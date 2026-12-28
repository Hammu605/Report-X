/**
 * Minimal browser-safe shim for `node:crypto` (`randomUUID`, `randomBytes`) used ONLY
 * by the dedicated Vite web app bundle (`vite.web.config.ts`) so Report-X's shared
 * `LabRepository` runs identically inside Chrome/Edge/Mobile browsers.
 */
class CryptoBytes extends Uint8Array {
  toString(encoding?: string): string {
    if (encoding === 'hex') {
      return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (encoding === 'base64url' || encoding === 'base64') {
      let binary = '';
      for (let i = 0; i < this.length; i++) {
        binary += String.fromCharCode(this[i]);
      }
      const b64 = btoa(binary);
      if (encoding === 'base64url') {
        return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      }
      return b64;
    }
    return new TextDecoder().decode(this);
  }
}

export function randomBytes(size: number): CryptoBytes {
  const bytes = new CryptoBytes(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function randomUUID(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export default { randomBytes, randomUUID };
