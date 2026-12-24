import { base64url, importJWK, jwtVerify } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPushEndpoint } from "./endpoint";
import { createVapidSigner, encryptPayload, loadVapid } from "./webPush";

const bytes = (text: string) => new Uint8Array(base64url.decode(text));

/** A private key from its public point and its secret number. */
const keyPair = async (point: string, d: string): Promise<CryptoKeyPair> => {
  const raw = bytes(point);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64url.encode(raw.slice(1, 33)),
    y: base64url.encode(raw.slice(33)),
  };
  const algorithm = { name: "ECDH", namedCurve: "P-256" };
  return {
    publicKey: await crypto.subtle.importKey("jwk", jwk, algorithm, true, []),
    privateKey: await crypto.subtle.importKey(
      "jwk",
      { ...jwk, d },
      algorithm,
      false,
      ["deriveBits"],
    ),
  };
};

/** The example in RFC 8291, section 5 and Appendix A. */
const RFC = {
  text: "When I grow up, I want to be a watermelon",
  p256dh:
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  publicKey:
    "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vC" +
    "YLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXL" +
    "WyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

describe("encryptPayload", () => {
  it("gives the RFC 8291 example exactly", async () => {
    const body = await encryptPayload(RFC.text, RFC, {
      salt: bytes(RFC.salt),
      keys: await keyPair(RFC.publicKey, RFC.privateKey),
    });
    expect(base64url.encode(body)).toBe(RFC.body);
  });

  it("uses a new salt and key every time", async () => {
    const [a, b] = await Promise.all([
      encryptPayload("שלום", RFC),
      encryptPayload("שלום", RFC),
    ]);
    expect(a.slice(0, 16)).not.toEqual(b.slice(0, 16));
    expect(a.slice(21, 86)).not.toEqual(b.slice(21, 86));
  });

  it("refuses a message that doesn't fit, and broken keys", async () => {
    await expect(encryptPayload("a".repeat(3994), RFC)).rejects.toThrow();
    await expect(encryptPayload("a".repeat(3993), RFC)).resolves.toHaveLength(
      86 + 3993 + 17,
    );
    const p256dh = `B${"A".repeat(86)}`;
    await expect(encryptPayload("a", { ...RFC, p256dh })).rejects.toThrow();
  });
});

const ENV = {
  VAPID_PUBLIC_KEY: RFC.publicKey,
  VAPID_PRIVATE_KEY: RFC.privateKey,
  APP_URL: "https://talkback.example",
};

describe("VAPID", () => {
  afterEach(() => vi.restoreAllMocks());

  it("signs a token for the push service, once per service", async () => {
    const sign = createVapidSigner(loadVapid(ENV)!);
    const header = await sign("https://fcm.googleapis.com/fcm/send/abc");
    const [, jwt, key] = /^vapid t=(.+), k=(.+)$/.exec(header)!;
    expect(key).toBe(RFC.publicKey);
    const point = bytes(RFC.publicKey);
    const { payload, protectedHeader } = await jwtVerify(
      jwt!,
      await importJWK(
        {
          kty: "EC",
          crv: "P-256",
          x: base64url.encode(point.slice(1, 33)),
          y: base64url.encode(point.slice(33)),
        },
        "ES256",
      ),
      { audience: "https://fcm.googleapis.com" },
    );
    expect(protectedHeader).toEqual({ typ: "JWT", alg: "ES256" });
    expect(payload.sub).toBe(ENV.APP_URL);
    const hours = (payload.exp! - Date.now() / 1000) / 3600;
    // Push services refuse more than 24 hours.
    expect(hours).toBeGreaterThan(11);
    expect(hours).toBeLessThanOrEqual(12);

    expect(await sign("https://fcm.googleapis.com/fcm/send/other")).toBe(
      header,
    );
    expect(await sign("https://web.push.apple.com/x")).not.toBe(header);
  });

  it("is off without keys, and with wrong ones, without printing them", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(loadVapid({})).toBeNull();
    expect(log).not.toHaveBeenCalled();
    for (const changes of [
      { VAPID_PRIVATE_KEY: undefined },
      { VAPID_PRIVATE_KEY: "wrong-secret" },
      { VAPID_PUBLIC_KEY: "wrong" },
      { APP_URL: undefined },
    ])
      expect(loadVapid({ ...ENV, ...changes })).toBeNull();
    expect(log).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/wrong-secret|yfWPiYE/);
  });
});

describe("isPushEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://android.googleapis.com/gcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QAbc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (url) => expect(isPushEndpoint(url)).toBe(true));

  it.each([
    "http://fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://user:pass@fcm.googleapis.com/x",
    "https://user@fcm.googleapis.com/x",
    "https://fcm.googleapis.com@evil.example/x",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com",
    "https://evilfcm.googleapis.com/x",
    "https://storage.googleapis.com/x",
    "https://notify.windows.com.evil.example/x",
    "https://evilnotify.windows.com/x",
    "https://127.0.0.1/x",
    "https://localhost/x",
    "https://[::1]/x",
    "https://169.254.169.254/latest/meta-data",
    "file:///etc/passwd",
    "not a url",
    "",
  ])("refuses %j", (url) => expect(isPushEndpoint(url)).toBe(false));
});
