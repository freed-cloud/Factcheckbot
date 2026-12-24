import { type Env, maxMessagesPerHour } from "./env";
import { errorName, log } from "./log";
import type { LimitStatus } from "./seen-messages";
import { SEEN_STORE_NAME } from "./dedup";
import type { IncomingMessage } from "./webhook";

/**
 * Telt een bericht mee voor de limiet per afzender per uur. Zo kan niemand jouw
 * tegoed bij Perplexity opmaken. Werkt de opslag even niet, dan laten we het bericht door.
 */
export async function checkLimit(env: Env, message: IncomingMessage): Promise<LimitStatus> {
  const max = maxMessagesPerHour(env);
  const sender = message.fromUserId ?? message.from;
  const namespace = env.SEEN_MESSAGES;
  if (max === 0 || !namespace || !sender) return "ok";
  try {
    const key = `limiet:${await senderCode(sender, env.META_APP_SECRET)}`;
    return await namespace.get(namespace.idFromName(SEEN_STORE_NAME)).countMessage(key, max);
  } catch (error) {
    log("limit_unavailable", { error: errorName(error) }, "warn");
    return "ok";
  }
}

/**
 * Code voor een afzender. Een gewone hash van een telefoonnummer is te kraken door alle
 * nummers te proberen; daarom rekenen we met het app-secret erbij (HMAC).
 */
export async function senderCode(sender: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const code = await crypto.subtle.sign("HMAC", key, encoder.encode(sender));
  return Array.from(new Uint8Array(code), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
