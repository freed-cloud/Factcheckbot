import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";

/** Zo lang onthouden we dat een bericht al binnen was. */
export const KEEP_FOR_MS = 2 * 24 * 60 * 60 * 1000;
/** Zo vaak ruimen we oude codes op. */
export const CLEANUP_EVERY_MS = 12 * 60 * 60 * 1000;
/** De limiet per afzender geldt per uur, geteld vanaf het eerste bericht. */
export const LIMIT_WINDOW_MS = 60 * 60 * 1000;
/** Maximaal aantal sleutels per delete-opdracht van Cloudflare. */
const DELETE_BATCH = 128;

/** "ok" = mag door, "limit_reached" = net te veel (een keer melden), "over_limit" = daarna, niets sturen. */
export type LimitStatus = "ok" | "limit_reached" | "over_limit";

interface Counter {
  since: number;
  count: number;
}

/**
 * Een kleine opslag bij Cloudflare (een Durable Object) die onthoudt welke berichten
 * al binnen zijn. Meta stuurt hetzelfde bericht soms twee keer; zo krijgt de gebruiker
 * toch maar één antwoord.
 *
 * Er staat alleen een onherkenbare code (SHA-256-hash) van het bericht-ID in, nooit
 * de tekst of het telefoonnummer. Na twee dagen wordt de code verwijderd.
 *
 * Voor de limiet per uur staat er ook een teller per afzender in, onder een code
 * die zonder het app-secret niet terug te rekenen is naar een telefoonnummer.
 * Je hoeft hiervoor niets in te stellen: Cloudflare maakt de opslag zelf aan.
 */
export class SeenMessages extends DurableObject<Env> {
  /** Geeft true de eerste keer dat een code langskomt, en false bij elke herhaling. */
  async firstTime(key: string): Promise<boolean> {
    const storage = this.ctx.storage;
    if ((await storage.get<number>(key)) !== undefined) return false;
    await storage.put(key, Date.now());
    if ((await storage.getAlarm()) === null) await storage.setAlarm(Date.now() + CLEANUP_EVERY_MS);
    return true;
  }

  /** Telt een bericht van een afzender mee en zegt of het nog binnen de limiet valt. */
  async countMessage(key: string, max: number): Promise<LimitStatus> {
    const storage = this.ctx.storage;
    const now = Date.now();
    const saved = await storage.get<Counter>(key);
    const counter = saved && now - saved.since < LIMIT_WINDOW_MS ? saved : { since: now, count: 0 };
    const count = counter.count + 1;
    if (count > max + 1) return "over_limit";
    await storage.put(key, { since: counter.since, count });
    if ((await storage.getAlarm()) === null) await storage.setAlarm(now + CLEANUP_EVERY_MS);
    return count > max ? "limit_reached" : "ok";
  }

  /** Ruimt codes op die ouder zijn dan twee dagen, en tellers waarvan het uur voorbij is. */
  override async alarm(): Promise<void> {
    const storage = this.ctx.storage;
    const now = Date.now();
    const entries = await storage.list<number | Counter>();
    const expired: string[] = [];
    for (const [key, value] of entries) {
      const old = typeof value === "number" ? value < now - KEEP_FOR_MS : now - value.since >= LIMIT_WINDOW_MS;
      if (old) expired.push(key);
    }
    for (let i = 0; i < expired.length; i += DELETE_BATCH) {
      await storage.delete(expired.slice(i, i + DELETE_BATCH));
    }
    if (entries.size > expired.length) await storage.setAlarm(Date.now() + CLEANUP_EVERY_MS);
  }
}
