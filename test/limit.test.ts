import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleMessage } from "../src/bot";
import { maxMessagesPerHour } from "../src/env";
import { senderCode } from "../src/limit";
import { LIMIT_REPLY } from "../src/reply";
import { CLEANUP_EVERY_MS, LIMIT_WINDOW_MS } from "../src/seen-messages";
import { APP_SECRET, captureLogs, fakeInternet, logEvents, seenMessagesWithStorage, testEnv, USER_PHONE } from "./helpers";

let logs: () => string[];
beforeEach(() => {
  logs = captureLogs();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const claim = (id: number, from = USER_PHONE, type = "text") => ({
  id: `wamid.${from}-${type}-${id}`,
  type,
  from,
  text: "Contant geld wordt volgend jaar in heel Nederland afgeschaft.",
});

describe("limiet per afzender", () => {
  it("vraagt na het maximum de AI niet meer en meldt dat één keer", async () => {
    const internet = fakeInternet();
    const env = testEnv({ MAX_MESSAGES_PER_HOUR: "2" });
    for (let i = 0; i < 5; i++) await handleMessage(claim(i), env);
    expect(internet.perplexity).toHaveLength(2);
    expect(internet.sentTexts()).toHaveLength(3);
    expect(internet.sentTexts()[2]).toBe(LIMIT_REPLY);
    expect(logEvents(logs()).filter((event) => event.event === "over_limit")).toHaveLength(2);
    expect(logs().join("\n")).not.toContain(USER_PHONE);
  });

  it("telt per afzender en telt reactie-emoji's niet mee", async () => {
    const internet = fakeInternet();
    const env = testEnv({ MAX_MESSAGES_PER_HOUR: "1" });
    await handleMessage(claim(1, USER_PHONE, "reaction"), env);
    await handleMessage(claim(1), env);
    await handleMessage(claim(1, "31687654321"), env);
    expect(internet.perplexity).toHaveLength(2);
    expect(internet.sentTexts()).not.toContain(LIMIT_REPLY);
  });

  it("telt een dubbel bezorgd bericht maar één keer", async () => {
    const internet = fakeInternet();
    const env = testEnv({ MAX_MESSAGES_PER_HOUR: "1" });
    await handleMessage(claim(1), env);
    await handleMessage(claim(1), env);
    expect(internet.sentTexts()).toHaveLength(1);
    expect(internet.sentTexts()).not.toContain(LIMIT_REPLY);
  });

  it("begint na een uur opnieuw en ruimt tellers op", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z") });
    const { store, storage } = seenMessagesWithStorage();
    expect(await store.countMessage("limiet:a", 1)).toBe("ok");
    expect(await store.countMessage("limiet:a", 1)).toBe("limit_reached");
    expect(await store.countMessage("limiet:a", 1)).toBe("over_limit");
    vi.setSystemTime(Date.now() + LIMIT_WINDOW_MS);
    expect(await store.countMessage("limiet:a", 1)).toBe("ok");

    await store.firstTime("bericht");
    vi.setSystemTime(Date.now() + CLEANUP_EVERY_MS);
    await store.alarm();
    expect([...storage.data.keys()]).toEqual(["bericht"]);
  });

  it("laat berichten door als de opslag even niet werkt", async () => {
    const internet = fakeInternet();
    const env = testEnv({
      SEEN_MESSAGES: {
        idFromName: () => ({}),
        get: () => ({
          firstTime: async () => true,
          countMessage: async () => {
            throw new Error("storing");
          },
        }),
      } as unknown as ReturnType<typeof testEnv>["SEEN_MESSAGES"],
    });
    await handleMessage(claim(1), env);
    expect(internet.perplexity).toHaveLength(1);
  });

  it("maakt een code waar het telefoonnummer niet in staat en die van het geheim afhangt", async () => {
    const code = await senderCode(USER_PHONE, APP_SECRET);
    expect(code).toMatch(/^[0-9a-f]{64}$/);
    expect(code).not.toBe(await senderCode(USER_PHONE, "ander-geheim"));
  });

  it.each([
    ["25", 25],
    ["0", 0],
    ["", 10],
    ["veel", 10],
    ["-1", 10],
    [undefined, 10],
  ])("leest de instelling %s als %s", (value, expected) => {
    expect(maxMessagesPerHour(testEnv({ MAX_MESSAGES_PER_HOUR: value }))).toBe(expected);
  });
});
