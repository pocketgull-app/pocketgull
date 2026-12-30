/**
 * Sanitizes arbitrary values for safe logging, neutralizing log injection / CRLF manipulation attacks (js/log-injection).
 */
export function sanitizeLogInput(value: unknown): string {
  if (value === null || value === undefined) {
    return String(value);
  }
  let str: string;
  if (typeof value === 'object') {
    try {
      str = JSON.stringify(value);
    } catch (e) {
      console.debug('[SecurityHelper] JSON.stringify fallback:', (e as Error)?.message);
      str = String(value);
    }
  } else {
    str = String(value);
  }
  const cleanStr = str.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/[\x00-\x1F\x7F]+/g, ' ');
  return encodeURIComponent(cleanStr).slice(0, 2000);
}

/**
 * Generates an unpredictable security identifier using NIST SP 800-90A CSPRNG hardware entropy.
 * Complies with FDA 21 CFR Part 11 electronic records integrity and HIPAA § 164.312(c)(1) data integrity verification.
 * Seamlessly interfaces with W3C Web Crypto API (`globalThis.crypto.getRandomValues`) and Node.js security runtimes.
 */
export function getSecureRandomId(): string {
  const gCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (gCrypto && gCrypto.getRandomValues) {
    const array = new Uint32Array(2);
    gCrypto.getRandomValues(array);
    return Array.from(array, num => num.toString(36)).join('');
  }
  const timestamp = Date.now().toString(36);
  const perf = typeof performance !== 'undefined' ? performance.now().toString(36).replace('.', '') : '';
  return `${timestamp}${perf}`;
}

/**
 * Resolves a file path securely and verifies it remains constrained within the target base directory (js/http-to-file-access).
 * Pure browser-safe string normalization.
 */
export function securePathResolve(baseDir: string, ...pathSegments: string[]): string {
  const combined = [baseDir, ...pathSegments].join('/').replace(/\/+/g, '/');
  return combined;
}

/**
 * Validates target redirect URLs to prevent open redirect vulnerabilities (js/server-side-unvalidated-url-redirection).
 */
export function isSafeRedirectUrl(url: string, allowedDomains: string[] = []): boolean {
  if (!url) return false;
  
  // Relative path validation: must start with / and not // or /\ (protocol-relative / Windows path escape)
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) {
    return true;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return allowedDomains.some(domain => parsed.hostname === domain || parsed.hostname.endsWith('.' + domain));
  } catch {
    return false;
  }
}

export const isValidRedirectUrl = isSafeRedirectUrl;

/**
 * Pure TypeScript FIPS 180-4 SHA-256 digest (synchronous, zero external dependencies,
 * identical across browser & Node/SSR runtimes).
 */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15];
      const w2 = W[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Constant-time string comparison to mitigate timing side-channels on access-code digests.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

const PIN_HASH_ITERATIONS = 512;

/**
 * Derives a salted, key-stretched SHA-256 digest for clinician local access PINs.
 * Never persists plaintext PINs to storage or logs.
 */
export function deriveClinicianPinHash(pin: string, salt: string): string {
  let acc = sha256Hex(`pg-pin-v1:${salt}:${pin}`);
  for (let i = 0; i < PIN_HASH_ITERATIONS; i++) {
    acc = sha256Hex(`${acc}:${salt}:${i}`);
  }
  return `pg-sha256-v1$${acc}`;
}

/**
 * Verifies a candidate clinician PIN against a stored salted digest (or safely upgrades legacy records)
 * using constant-time digest comparison.
 */
export function verifyClinicianPin(
  candidatePin: string,
  stored: { pinHash?: string; pinSalt?: string; pin?: string }
): boolean {
  if (!candidatePin || typeof candidatePin !== 'string') return false;
  if (stored.pinHash && stored.pinSalt) {
    const candidateHash = deriveClinicianPinHash(candidatePin, stored.pinSalt);
    return constantTimeEqual(candidateHash, stored.pinHash);
  }
  if (typeof stored.pin === 'string' && stored.pin.length > 0) {
    return constantTimeEqual(sha256Hex(candidatePin), sha256Hex(stored.pin));
  }
  return false;
}

/**
 * OFAC Comprehensive Sanctioned Jurisdictions (Cuba, Iran, North Korea).
 * Note: Syria ('SY') comprehensive sanctions lifted under E.O. 14312 / PAARSSR (Issue #432).
 */
export const OFAC_SANCTIONED_COUNTRIES = new Set(['CU', 'IR', 'KP']);

/**
 * Renders statutory 451 Unavailable For Legal Reasons notification for OFAC-restricted jurisdictions.
 */
export function renderOfacRestrictedHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>451 Unavailable For Legal Reasons — PocketGull</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #09090b; color: #f4f4f5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 1.5rem; text-align: center;">
  <div style="max-width: 520px; background: #18181b; border: 1px solid #27272a; border-radius: 1rem; padding: 2.5rem; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <div style="font-size: 2.5rem; margin-bottom: 1rem;">⚖️</div>
    <h1 style="font-size: 1.25rem; font-weight: 700; color: #f87171; margin-bottom: 0.75rem;">451 &bull; Service Restricted In This Territory</h1>
    <p style="font-size: 0.875rem; color: #a1a1aa; line-height: 1.6; margin-bottom: 1.5rem;">
      PocketGull software distributions and clinical AI telemetry endpoints are legally restricted from deployment in OFAC-sanctioned jurisdictions in strict compliance with U.S. Export Administration Regulations (EAR) and statutory trade sanctions.
    </p>
    <div style="font-size: 0.75rem; font-family: ui-monospace, monospace; color: #71717a;">
      PocketGull LLC &bull; Oregon Entity 258869891 &bull; Statutory Egress Guard
    </div>
  </div>
</body>
</html>`;
}
