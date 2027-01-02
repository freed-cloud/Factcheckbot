import { isFirstDelivery } from "./dedup";
import type { Env } from "./env";
import { isGreetingOrHelp } from "./greeting";
import { checkLimit } from "./limit";
import { errorName, log, type LogDetails } from "./log";
import { AiError, AiTimeoutError, aiErrorHint, checkClaim, isClipped } from "./perplexity";
import { CLIPPED_NOTE, ERROR_REPLY, formatCheckReply, HOW_IT_WORKS, LIMIT_REPLY, ONLY_TEXT, TIMEOUT_REPLY } from "./reply";
import type { IncomingMessage } from "./webhook";
import {
  describeWhatsAppError,
  isTemporaryWhatsAppError,
  type Recipient,
  replyTarget,
  SEND_TIMEOUT_MS,
  sendText,
  showTypingIndicator,
} from "./whatsapp";

/**
 * De AI-check stopt na 20 seconden. Cloudflare geeft de bot in totaal 30 seconden na het
 * antwoord aan Meta; zo blijft er tijd over om het antwoord te versturen (hooguit 6 seconden).
 */
export const AI_TIMEOUT_MS = 20_000;

/** Zo lang mag een bericht in totaal duren, iets minder dan de 30 seconden van Cloudflare. */
export const TOTAL_TIME_MS = 28_000;

/** Even wachten voordat een mislukt antwoord opnieuw wordt verstuurd. */
const RETRY_PAUSE_MS = 1_000;

/** Is er na de pauze minder tijd over dan dit, dan heeft opnieuw versturen geen zin. */
const MIN_RETRY_TIME_MS = 2_000;

/** WhatsApp laat de bot tot 24 uur na een bericht antwoorden. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Berichten zonder tekst: daarop zegt de bot dat hij alleen tekst kan checken. */
const NON_TEXT_TYPES = new Set([
  "image",
  "video",
  "audio", // ook spraakberichten
  "document",
  "sticker",
  "location",
  "contacts",
  "unsupported", // bijvoorbeeld een peiling of een foto die je maar één keer kunt bekijken
]);

export interface BotOptions {
  /** Alleen voor tests: een kortere time-out. */
  aiTimeoutMs?: number;
  /** Alleen voor tests: een vaste datum. */
  now?: () => Date;
  /** Alleen voor tests: een kortere pauze voor een tweede poging (AI-check of versturen). */
  retryPauseMs?: number;
  /** Alleen voor tests: minder tijd in totaal. */
  totalTimeMs?: number;
}

/**
 * Handelt één binnenkomend bericht af en stuurt precies één antwoord terug
 * (of niets, bij een reactie-emoji, een dubbel bezorgd bericht, een bericht van meer dan
 * 24 uur oud of ver over de limiet).
 */
export async function handleMessage(message: IncomingMessage, env: Env, options: BotOptions = {}): Promise<void> {
  const timing: ReplyTiming = {
    deadline: Date.now() + (options.totalTimeMs ?? TOTAL_TIME_MS),
    pauseMs: options.retryPauseMs ?? RETRY_PAUSE_MS,
  };
  const recipient = replyTarget(message);
  if (!recipient) {
    log("message_without_sender", { type: message.type }, "warn");
    return;
  }

  // Was de bot een tijd onbereikbaar, dan stuurt Meta gemiste berichten tot 7 dagen later alsnog.
  // Na 24 uur weigert WhatsApp het antwoord, dus dan zou een check alleen tegoed kosten.
  if (message.sentAt !== undefined && Date.now() - message.sentAt >= REPLY_WINDOW_MS) {
    log("old_message_ignored", { type: message.type, hint: "ouder dan 24 uur, antwoorden mag niet meer" }, "warn");
    return;
  }

  if (!(await isFirstDelivery(env, message.id))) {
    log("duplicate_ignored", { type: message.type });
    return;
  }

  if (message.type !== "text" && message.type !== "request_welcome" && !NON_TEXT_TYPES.has(message.type)) {
    // Bijvoorbeeld een reactie-emoji op een eerder antwoord: daar reageren we niet op.
    log("message_type_ignored", { type: message.type });
    return;
  }

  const limit = await checkLimit(env, message);
  if (limit !== "ok") {
    log(limit, { hint: "aan te passen met MAX_MESSAGES_PER_HOUR" }, "warn");
    if (limit === "limit_reached") await reply(env, recipient, LIMIT_REPLY, "limit", timing);
    return;
  }

  if (message.type === "request_welcome") {
    await reply(env, recipient, HOW_IT_WORKS, "welcome", timing);
    return;
  }
  if (NON_TEXT_TYPES.has(message.type)) {
    await reply(env, recipient, ONLY_TEXT, "only_text", timing);
    return;
  }
  const text = message.text?.trim() ?? "";
  if (!text || isGreetingOrHelp(text)) {
    await reply(env, recipient, HOW_IT_WORKS, "how_it_works", timing);
    return;
  }

  // 'Aan het typen…' loopt tegelijk met de AI-check, zodat de 30 seconden van Cloudflare ruim genoeg zijn.
  const typing = showTypingIndicator(env, message.id);

  const started = Date.now();
  let answer: string;
  let kind: string;
  try {
    const result = await checkClaim(text, env, {
      timeoutMs: options.aiTimeoutMs ?? AI_TIMEOUT_MS,
      today: options.now?.() ?? new Date(),
      ...(options.retryPauseMs !== undefined ? { retryPauseMs: options.retryPauseMs } : {}),
    });
    log("check_done", { verdict: result.verdict, sources: result.sources.length, ms: Date.now() - started });
    const clipped = isClipped(text);
    if (result.verdict === "no_claim") {
      answer = clipped ? `${HOW_IT_WORKS}\n\n${CLIPPED_NOTE}` : HOW_IT_WORKS;
      kind = "no_claim";
    } else {
      answer = formatCheckReply(result, clipped);
      kind = "check";
    }
  } catch (error) {
    if (error instanceof AiTimeoutError) {
      log("ai_timeout", { ms: Date.now() - started, hint: "zet PERPLEXITY_PRESET op fast" }, "warn");
      answer = TIMEOUT_REPLY;
      kind = "timeout";
    } else {
      log("ai_error", describeAiError(error), "error");
      answer = ERROR_REPLY;
      kind = "ai_error";
    }
  }

  await typing; // zodat 'aan het typen…' nooit pas na het antwoord verschijnt
  await reply(env, recipient, answer, kind, timing);
}

interface ReplyTiming {
  /** Tot dit tijdstip mag de bot met dit bericht bezig zijn. */
  deadline: number;
  pauseMs: number;
}

/** Stuurt het antwoord. Heeft Meta een storing, dan nog één keer, als daar tijd voor is. */
async function reply(env: Env, recipient: Recipient, body: string, kind: string, timing: ReplyTiming): Promise<void> {
  try {
    await sendText(env, recipient, body);
    log("reply_sent", { kind, length: body.length });
    return;
  } catch (error) {
    const timeLeft = timing.deadline - Date.now() - timing.pauseMs;
    if (!isTemporaryWhatsAppError(error) || timeLeft < MIN_RETRY_TIME_MS) {
      log("reply_failed", { kind, ...describeWhatsAppError(error) }, "error");
      return;
    }
    log("reply_retry", { kind, ...describeWhatsAppError(error) }, "warn");
  }

  await new Promise((resolve) => setTimeout(resolve, timing.pauseMs));
  try {
    await sendText(env, recipient, body, Math.min(SEND_TIMEOUT_MS, timing.deadline - Date.now()));
    log("reply_sent", { kind, length: body.length, attempt: 2 });
  } catch (error) {
    log("reply_failed", { kind, attempt: 2, ...describeWhatsAppError(error) }, "error");
  }
}

function describeAiError(error: unknown): LogDetails {
  if (!(error instanceof AiError)) return { error: errorName(error) };
  const details: LogDetails = { error: "AiError", reason: error.reason };
  const hint = aiErrorHint(error);
  if (hint) details.hint = hint;
  return details;
}
