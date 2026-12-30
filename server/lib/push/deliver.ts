import { z } from "zod";
import type { Bindings } from "../../env";
import type { Db } from "../reports/session";
import { isPushEndpoint } from "./endpoint";
import { createVapidSigner, encryptPayload, loadVapid } from "./webPush";

/*
 * Sends the notifications that wait for push (specs/14-notifications.md). Owner:
 * Track C. Never log an endpoint or a key: an endpoint is enough to send to.
 */

/**
 * Notifications per run, and about as many messages. Encrypting one takes about
 * 1 ms, and the free plan allows 10 ms of CPU and 50 requests.
 */
export const PUSH_BATCH = 5;
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 5_000;
const HOUR = 3600;

const claimedSchema = z.array(
  z.object({
    id: z.string(),
    type: z.string(),
    title: z.string(),
    body: z.string(),
    url: z.string(),
    push_attempts: z.number(),
    subscriptions: z.array(
      z.object({
        id: z.string(),
        endpoint: z.string(),
        p256dh: z.string(),
        auth: z.string(),
      }),
    ),
  }),
);
type Claimed = z.infer<typeof claimedSchema>[number];
type Subscription = Claimed["subscriptions"][number];
type Outcome = "accepted" | "gone" | "error";

/**
 * Claims one batch and sends it. `proactive: false` leaves the digest and the
 * reminders waiting. Throws only when the batch can't be read.
 */
export async function deliverPendingPushes(
  env: Bindings,
  db: Db,
  { proactive }: { proactive: boolean },
) {
  const { data, error } = await db.rpc("claim_pending_push_notifications", {
    p_limit: PUSH_BATCH,
    p_include_proactive: proactive,
  });
  if (error) throw new Error("Could not claim the pending pushes");
  const claimed = claimedSchema.parse(data);

  const summary = { claimed: claimed.length, sent: 0, skipped: 0, failed: 0 };
  const vapid = loadVapid(env);
  const dryRun = env.PUSH_DRY_RUN === "true" || !vapid;
  const sign = vapid && !dryRun ? createVapidSigner(vapid) : null;

  for (const item of claimed) {
    // One failing notification doesn't stop the others. If saving its status
    // fails, the claim expires and it's sent again: rather twice than never.
    try {
      const status = sign ? await send(db, item, sign) : "skipped";
      if (status === "retry") continue;
      const { error: notSaved } = await db
        .from("notifications")
        .update({ push_status: status })
        .eq("id", item.id);
      if (notSaved) throw new Error();
      summary[status] += 1;
    } catch {
      console.error("push delivery failed", { notificationId: item.id });
    }
  }
  return { ...summary, dry_run: dryRun };
}

async function send(
  db: Db,
  item: Claimed,
  sign: ReturnType<typeof createVapidSigner>,
): Promise<"sent" | "skipped" | "failed" | "retry"> {
  const message = JSON.stringify({
    title: item.title,
    body: item.body,
    url: item.url,
    // A second delivery of the same notification replaces the first.
    tag: item.id,
    icon: "/icons/icon-192.png?v=3",
    badge: "/icons/badge-72.png?v=3",
  });
  // Yesterday's "tomorrow" is wrong, so reminders expire sooner.
  const ttl = /^(weekly|reminder)/.test(item.type) ? 6 * HOUR : 24 * HOUR;

  const outcomes = await Promise.all(
    item.subscriptions.map(async (subscription) => {
      const outcome = await sendToDevice(subscription, message, ttl, sign);
      if (outcome === "gone") {
        const { error } = await db
          .from("push_subscriptions")
          .delete()
          .eq("id", subscription.id);
        if (error) console.error("stale push subscription not deleted");
      }
      return outcome;
    }),
  );
  if (outcomes.includes("accepted")) return "sent";
  // Nobody left to send to.
  if (!outcomes.includes("error")) return "skipped";
  return item.push_attempts < MAX_ATTEMPTS ? "retry" : "failed";
}

async function sendToDevice(
  { endpoint, p256dh, auth }: Subscription,
  message: string,
  ttl: number,
  sign: ReturnType<typeof createVapidSigner>,
): Promise<Outcome> {
  // Checked when it was saved too. This is the line that makes the request.
  if (!isPushEndpoint(endpoint)) return "gone";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: await sign(endpoint),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(ttl),
      },
      body: await encryptPayload(message, { p256dh, auth }),
      // A redirect could lead anywhere, so it counts as an error.
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
    if (response.ok) return "accepted";
    if (response.status === 404 || response.status === 410) return "gone";
    console.error("push service refused", {
      host: new URL(endpoint).hostname,
      status: response.status,
    });
  } catch {
    console.error("push request failed", { host: new URL(endpoint).hostname });
  }
  return "error";
}
