import { base64url, importJWK, SignJWT } from "jose";
import type { Bindings } from "../../env";

/*
 * Web Push with the Web Crypto API only: the message encryption of RFC 8291
 * ("aes128gcm", RFC 8188) and the VAPID identification of RFC 8292.
 */

const encode = (text: string) =>
  new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>;

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function hkdf(
  salt: Uint8Array<ArrayBuffer>,
  secret: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bytes: number,
) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      key,
      bytes * 8,
    ),
  );
}

const P256 = { name: "ECDH", namedCurve: "P-256" };
/** One record has to hold the text, the padding mark and the 16-byte tag. */
const RECORD_SIZE = 4096;
const MAX_TEXT = 3993;

/** A device's keys, as PushSubscription.toJSON() gives them. */
export type PushKeys = { p256dh: string; auth: string };

/**
 * The encrypted body for one device. Tests pass `fixed` to get the example of
 * the RFC. Otherwise the keys and the salt are new every time, as they must be.
 */
export async function encryptPayload(
  text: string,
  { p256dh, auth }: PushKeys,
  fixed?: { salt: Uint8Array<ArrayBuffer>; keys: CryptoKeyPair },
): Promise<Uint8Array<ArrayBuffer>> {
  const plaintext = encode(text);
  if (plaintext.length > MAX_TEXT) throw new Error("The message is too long");
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ours =
    fixed?.keys ??
    ((await crypto.subtle.generateKey(P256, false, [
      "deriveBits",
    ])) as CryptoKeyPair);
  const ourPublic = new Uint8Array(
    (await crypto.subtle.exportKey("raw", ours.publicKey)) as ArrayBuffer,
  );
  const theirPublic = concat(base64url.decode(p256dh));
  const theirKey = await crypto.subtle.importKey(
    "raw",
    theirPublic,
    P256,
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      // The Workers types call this field $public, but it is `public`.
      { name: "ECDH", public: theirKey } as unknown as {
        name: string;
        $public: CryptoKey;
      },
      ours.privateKey,
      256,
    ),
  );

  const input = await hkdf(
    concat(base64url.decode(auth)),
    shared,
    concat(encode("WebPush: info\0"), theirPublic, ourPublic),
    32,
  );
  const [key, nonce] = await Promise.all([
    hkdf(salt, input, encode("Content-Encoding: aes128gcm\0"), 16),
    hkdf(salt, input, encode("Content-Encoding: nonce\0"), 12),
  ]);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]),
    // 2 marks the last record. There is no padding.
    concat(plaintext, new Uint8Array([2])),
  );

  const header = new Uint8Array(5);
  new DataView(header.buffer).setUint32(0, RECORD_SIZE);
  header[4] = ourPublic.length;
  return concat(salt, header, ourPublic, new Uint8Array(encrypted));
}

/** Who we are, for the push services. */
export type Vapid = {
  publicKey: string;
  privateKey: string;
  /** Where a push service can reach us: our own address. */
  subject: string;
};

/** Null when the keys are missing or malformed, and then push is off. */
export function loadVapid(
  env: Pick<Bindings, "VAPID_PUBLIC_KEY" | "VAPID_PRIVATE_KEY" | "APP_URL">,
): Vapid | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, APP_URL } = env;
  if (!VAPID_PUBLIC_KEY && !VAPID_PRIVATE_KEY) return null;
  if (
    // An uncompressed P-256 point and its 32-byte private half.
    !/^B[\w-]{86}$/.test(VAPID_PUBLIC_KEY ?? "") ||
    !/^[\w-]{43}$/.test(VAPID_PRIVATE_KEY ?? "") ||
    !APP_URL?.startsWith("https://")
  ) {
    console.error("The VAPID keys or APP_URL are not valid. Push is off.");
    return null;
  }
  return {
    publicKey: VAPID_PUBLIC_KEY!,
    privateKey: VAPID_PRIVATE_KEY!,
    subject: APP_URL,
  };
}

/** Signs the Authorization header, once per push service. */
export function createVapidSigner(vapid: Vapid) {
  const point = base64url.decode(vapid.publicKey);
  const key = importJWK(
    {
      kty: "EC",
      crv: "P-256",
      x: base64url.encode(point.slice(1, 33)),
      y: base64url.encode(point.slice(33)),
      d: vapid.privateKey,
    },
    "ES256",
  );
  // Handled where it's awaited. This only avoids an "unhandled" warning.
  key.catch(() => {});
  const headers = new Map<string, Promise<string>>();
  return (endpoint: string): Promise<string> => {
    const { origin } = new URL(endpoint);
    let header = headers.get(origin);
    if (!header) {
      header = key
        .then((signingKey) =>
          new SignJWT()
            .setProtectedHeader({ typ: "JWT", alg: "ES256" })
            .setAudience(origin)
            .setSubject(vapid.subject)
            .setExpirationTime("12h")
            .sign(signingKey),
        )
        .then((jwt) => `vapid t=${jwt}, k=${vapid.publicKey}`);
      headers.set(origin, header);
    }
    return header;
  };
}
