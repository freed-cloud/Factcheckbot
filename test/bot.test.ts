import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleMessage } from "../src/bot";
import { MAX_INPUT_CHARS } from "../src/perplexity";
import { CLIPPED_NOTE, ERROR_REPLY, HOW_IT_WORKS, MAX_REPLY_LENGTH, TIMEOUT_REPLY } from "../src/reply";
import {
  agentResponse,
  captureLogs,
  FALSE_CLAIM_ANSWER,
  fakeInternet,
  logEvents,
  MESSAGE_ID,
  testEnv,
  USER_PHONE,
} from "./helpers";

const message = {
  id: MESSAGE_ID,
  type: "text",
  from: USER_PHONE,
  text: "De Tweede Kamer heeft vorige week besloten dat contant geld per 2027 wordt afgeschaft.",
};

let logs: () => string[];

beforeEach(() => {
  logs = captureLogs();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("als de AI-check misgaat", () => {
  it("stopt na de time-out en stuurt een kort excuusbericht", async () => {
    const internet = fakeInternet(
      (_body, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("Afgebroken", "AbortError")));
        }),
    );
    await handleMessage(message, testEnv(), { aiTimeoutMs: 25 });
    expect(internet.sentTexts()).toEqual([TIMEOUT_REPLY]);
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "ai_timeout" }));
  });

  it("stuurt een excuusbericht en logt een hint bij een verkeerde API-sleutel", async () => {
    const internet = fakeInternet(() => new Response('{"error":{"message":"Invalid API key"}}', { status: 401 }));
    await handleMessage(message, testEnv(), {});
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
    expect(logEvents(logs())).toContainEqual(
      expect.objectContaining({ event: "ai_error", reason: "http_401", hint: "PERPLEXITY_API_KEY klopt niet" }),
    );
  });

  it("stuurt een excuusbericht als het antwoord niet de afgesproken vorm heeft", async () => {
    const internet = fakeInternet(() =>
      Response.json({ status: "completed", output_text: "Daar kan ik helaas niets over zeggen." }),
    );
    await handleMessage(message, testEnv(), {});
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
  });
});

describe("als Perplexity even een storing heeft", () => {
  /** Perplexity geeft eerst deze fouten, daarna lukt het. */
  const failingChecks = (...failures: (() => Response)[]) => (): Response =>
    failures.shift()?.() ?? Response.json(agentResponse(FALSE_CLAIM_ANSWER));
  const status = (code: number) => () => new Response("", { status: code });

  it.each([500, 503, 429])("vraagt het nog één keer en stuurt dan het antwoord (%s)", async (code) => {
    const internet = fakeInternet(failingChecks(status(code)));
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.perplexity).toHaveLength(2);
    expect(internet.sentTexts()).toHaveLength(1);
    expect(internet.sentTexts()[0]).toContain("❌ Klopt niet");
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "ai_retry", reason: `http_${code}` }));
  });

  it("vraagt het ook opnieuw als de verbinding wegvalt", async () => {
    const internet = fakeInternet(
      failingChecks(() => {
        throw new TypeError("Verbinding verbroken");
      }),
    );
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.perplexity).toHaveLength(2);
    expect(internet.sentTexts()[0]).toContain("❌ Klopt niet");
  });

  it("stopt na de tweede keer", async () => {
    const internet = fakeInternet(failingChecks(status(503), status(503), status(503)));
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.perplexity).toHaveLength(2);
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
  });

  it.each([400, 401, 402, 403])("vraagt niet opnieuw als dat toch niet helpt (%s)", async (code) => {
    const internet = fakeInternet(failingChecks(status(code)));
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.perplexity).toHaveLength(1);
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
  });

  it("vraagt niet opnieuw als er te weinig tijd over is", async () => {
    const internet = fakeInternet(failingChecks(status(503)));
    await handleMessage(message, testEnv(), { retryPauseMs: 0, aiTimeoutMs: 4_000 });
    expect(internet.perplexity).toHaveLength(1);
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
  });
});

describe("een heel lang bericht", () => {
  const long = "Dit is een doorgestuurd bericht. ".repeat(100);

  it("zegt erbij dat alleen het eerste deel is gecheckt", async () => {
    const internet = fakeInternet();
    await handleMessage({ ...message, text: long }, testEnv(), {});
    const [answer = ""] = internet.sentTexts();
    expect(answer).toContain("❌ Klopt niet");
    expect(answer).toContain(CLIPPED_NOTE);
    expect(answer.length).toBeLessThanOrEqual(MAX_REPLY_LENGTH);
    expect(internet.perplexity[0]?.body.input).toContain("Dit is alleen het eerste deel");
  });

  it("zegt het ook als er in het eerste deel geen bewering staat", async () => {
    const internet = fakeInternet(() => Response.json(agentResponse("OORDEEL: Geen bewering\nUITLEG: Een groet.")));
    await handleMessage({ ...message, text: long }, testEnv(), {});
    expect(internet.sentTexts()).toEqual([`${HOW_IT_WORKS}\n\n${CLIPPED_NOTE}`]);
  });

  it("zegt niets bij een bericht dat precies past", async () => {
    const internet = fakeInternet();
    await handleMessage({ ...message, text: "a".repeat(MAX_INPUT_CHARS) }, testEnv(), {});
    expect(internet.sentTexts()[0]).not.toContain(CLIPPED_NOTE);
    expect(internet.perplexity[0]?.body.input).not.toContain("eerste deel");
  });
});

describe("als Perplexity de check niet afmaakt", () => {
  it.each([
    ["failed", "response_failed"],
    ["cancelled", "response_failed"],
    ["incomplete", "response_incomplete"],
  ])("stuurt bij status %s een excuusbericht, geen half antwoord", async (status, reason) => {
    const internet = fakeInternet(() =>
      Response.json({ ...agentResponse("OORDEEL: Klopt\nUITLEG: Het klopt dat [1]"), status }),
    );
    await handleMessage(message, testEnv(), {});
    expect(internet.sentTexts()).toEqual([ERROR_REPLY]);
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "ai_error", reason }));
  });
});

describe("als WhatsApp een fout geeft", () => {
  it("crasht niet en logt een hint", async () => {
    fakeInternet(undefined, () =>
      Response.json(
        { error: { message: "(#131030) Recipient phone number not in allowed list", code: 131030 } },
        { status: 400 },
      ),
    );
    await expect(handleMessage(message, testEnv(), {})).resolves.toBeUndefined();
    expect(logEvents(logs())).toContainEqual(
      expect.objectContaining({
        event: "reply_failed",
        code: 131030,
        hint: "dit nummer staat niet in de lijst met testontvangers (API Setup)",
      }),
    );
  });

  /** WhatsApp geeft bij het antwoord eerst deze fouten, daarna lukt het. */
  const failingAnswers = (...failures: (() => Response)[]) => (body: Record<string, unknown>): Response => {
    const failure = body.type === "text" ? failures.shift() : undefined;
    return failure ? failure() : Response.json({ messages: [{ id: "wamid.ANTWOORD" }] });
  };
  const outage = () => Response.json({ error: { code: 131000 } }, { status: 500 });

  it.each([500, 503, 429])("stuurt het antwoord nog één keer bij een tijdelijke fout (%s)", async (status) => {
    const internet = fakeInternet(
      undefined,
      failingAnswers(() => Response.json({ error: { code: 2 } }, { status })),
    );
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    const [first, second, ...rest] = internet.sentTexts();
    expect(rest).toEqual([]);
    expect(second).toBe(first);
    expect(internet.perplexity).toHaveLength(1);
    const events = logEvents(logs());
    expect(events).toContainEqual(expect.objectContaining({ event: "reply_retry", status }));
    expect(events).toContainEqual(expect.objectContaining({ event: "reply_sent", attempt: 2 }));
  });

  it("stopt na de tweede keer", async () => {
    const internet = fakeInternet(undefined, failingAnswers(outage, outage, outage));
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.sentTexts()).toHaveLength(2);
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "reply_failed", attempt: 2 }));
  });

  it("stuurt niet opnieuw bij een verlopen token", async () => {
    const internet = fakeInternet(
      undefined,
      failingAnswers(() => Response.json({ error: { code: 190 } }, { status: 401 })),
    );
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.sentTexts()).toHaveLength(1);
  });

  it("stuurt niet opnieuw als Meta niet op tijd antwoordt, want dan kan het bericht dubbel komen", async () => {
    const internet = fakeInternet(
      undefined,
      failingAnswers(() => {
        throw new DOMException("Te laat", "TimeoutError");
      }),
    );
    await handleMessage(message, testEnv(), { retryPauseMs: 0 });
    expect(internet.sentTexts()).toHaveLength(1);
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "reply_failed" }));
  });

  it("stuurt niet opnieuw als de tijd van Cloudflare bijna op is", async () => {
    const internet = fakeInternet(undefined, failingAnswers(outage));
    await handleMessage(message, testEnv(), { retryPauseMs: 0, totalTimeMs: 1_000 });
    expect(internet.sentTexts()).toHaveLength(1);
    expect(logEvents(logs())).toContainEqual(expect.objectContaining({ event: "reply_failed" }));
  });

  it("gaat door met de check als 'aan het typen…' niet lukt", async () => {
    let calls = 0;
    const internet = fakeInternet(undefined, () => {
      calls += 1;
      return calls === 1
        ? Response.json({ error: { code: 100 } }, { status: 400 })
        : Response.json({ messages: [{ id: "wamid.ANTWOORD" }] });
    });
    await handleMessage(message, testEnv(), {});
    expect(internet.perplexity).toHaveLength(1);
    expect(internet.sentTexts()).toHaveLength(1);
  });
});

describe("'aan het typen…'", () => {
  it("loopt tegelijk met de AI-check, maar komt altijd vóór het antwoord", async () => {
    const order: string[] = [];
    fakeInternet(
      () => {
        order.push("ai");
        return Response.json(agentResponse(FALSE_CLAIM_ANSWER));
      },
      async (body) => {
        if (body.status === "read") {
          order.push("typing-start");
          await new Promise((resolve) => setTimeout(resolve, 20));
          order.push("typing-done");
        } else {
          order.push("answer");
        }
        return Response.json({ messages: [{ id: "wamid.ANTWOORD" }] });
      },
    );
    await handleMessage(message, testEnv(), {});
    expect(order).toEqual(["typing-start", "ai", "typing-done", "answer"]);
  });
});

describe("zonder opslag voor dubbele berichten", () => {
  it("werkt de bot gewoon", async () => {
    const internet = fakeInternet();
    await handleMessage(message, testEnv({ SEEN_MESSAGES: undefined }), {});
    expect(internet.sentTexts()).toHaveLength(1);
  });
});
