/**
 * App lock. The PIN is verified against a PBKDF2 hash; biometrics ride on a
 * platform passkey (Face ID / Touch ID) registered on this device.
 *
 * This is a screen lock, not encryption at rest — someone with the unlocked
 * phone and developer tools could still read IndexedDB directly. It stops the
 * over-the-shoulder case, which is what it is for.
 */

const enc = new TextEncoder();

export function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of view) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return toB64(bits);
}

export async function hashPin(pin: string, iterations = 250_000): Promise<{ saltB64: string; hashB64: string; iterations: number }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { saltB64: toB64(salt), hashB64: await derive(pin, salt, iterations), iterations };
}

export async function verifyPin(pin: string, saltB64: string, hashB64: string, iterations: number): Promise<boolean> {
  if (!saltB64 || !hashB64) return false;
  const candidate = await derive(pin, fromB64(saltB64), iterations);
  // Constant-time-ish compare; both strings are the same fixed length.
  if (candidate.length !== hashB64.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ hashB64.charCodeAt(i);
  return diff === 0;
}

export async function biometricsAvailable(): Promise<boolean> {
  if (typeof PublicKeyCredential === 'undefined') return false;
  if (!window.isSecureContext) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Registers a platform passkey and returns its credential id. */
export async function registerBiometric(label: string): Promise<string | null> {
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'THE CARD', id: window.location.hostname },
        user: { id: userId, name: label || 'the-card', displayName: label || 'THE CARD' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
    return cred ? toB64(cred.rawId) : null;
  } catch {
    return null;
  }
}

/** Prompts Face ID / Touch ID. Resolves true only on a successful assertion. */
export async function assertBiometric(credentialIdB64: string): Promise<boolean> {
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromB64(credentialIdB64) as unknown as BufferSource }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
