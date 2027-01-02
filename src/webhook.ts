/** Eén binnenkomend WhatsApp-bericht, met alleen wat de bot nodig heeft. */
export interface IncomingMessage {
  /** WhatsApp-bericht-ID (wamid). Nooit loggen: er zit het telefoonnummer in verwerkt. */
  id: string;
  /** Soort bericht: text, image, video, audio, sticker, reaction, ... */
  type: string;
  /** Telefoonnummer van de afzender. Ontbreekt soms bij gebruikers met een WhatsApp-gebruikersnaam. */
  from?: string;
  /** Business-scoped user ID (BSUID) van de afzender; staat er ook als het telefoonnummer ontbreekt. */
  fromUserId?: string;
  /** De tekst, alleen bij tekstberichten. */
  text?: string;
  /** Wanneer het bericht is verstuurd (milliseconden sinds 1970). */
  sentAt?: number;
}

export interface ParsedWebhook {
  messages: IncomingMessage[];
  /** Aantal statusmeldingen (sent, delivered, read, failed): die negeren we. */
  statuses: number;
  /** Antwoorden van de bot die Meta wel aannam, maar niet kon afleveren: de foutcode, als die erbij staat. */
  undelivered: (number | undefined)[];
  /** Aantal berichten voor een ander WhatsApp-nummer dan dat van de bot. */
  otherNumber: number;
}

/**
 * Haalt de berichten uit een webhook van Meta. Statusmeldingen en berichten voor
 * een ander nummer worden alleen geteld; van een mislukte aflevering komt ook de foutcode mee.
 */
export function parseWebhook(payload: unknown, phoneNumberId: string): ParsedWebhook {
  const result: ParsedWebhook = { messages: [], statuses: 0, undelivered: [], otherNumber: 0 };
  if (!isRecord(payload) || payload.object !== "whatsapp_business_account") return result;

  for (const entry of asArray(payload.entry)) {
    if (!isRecord(entry)) continue;
    for (const change of asArray(entry.changes)) {
      if (!isRecord(change) || change.field !== "messages" || !isRecord(change.value)) continue;
      const value = change.value;

      const metadata = isRecord(value.metadata) ? value.metadata : {};
      const ownNumber = asString(metadata.phone_number_id) === phoneNumberId;

      const statuses = asArray(value.statuses);
      result.statuses += statuses.length;
      if (ownNumber) {
        for (const status of statuses) {
          if (isRecord(status) && status.status === "failed") result.undelivered.push(errorCode(status));
        }
      }

      const messages = asArray(value.messages);
      if (messages.length === 0) continue;
      if (!ownNumber) {
        result.otherNumber += messages.length;
        continue;
      }

      for (const raw of messages) {
        const message = toIncomingMessage(raw);
        if (message) result.messages.push(message);
      }
    }
  }
  return result;
}

/** Alleen de foutcode: in de tekst van Meta kan iets over de ontvanger staan. */
function errorCode(status: Record<string, unknown>): number | undefined {
  for (const error of asArray(status.errors)) {
    if (isRecord(error) && typeof error.code === "number") return error.code;
  }
  return undefined;
}

function toIncomingMessage(raw: unknown): IncomingMessage | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const type = asString(raw.type);
  if (!id || !type) return null;

  const message: IncomingMessage = { id, type };
  const from = asString(raw.from);
  const fromUserId = asString(raw.from_user_id);
  if (from) message.from = from;
  if (fromUserId) message.fromUserId = fromUserId;
  const seconds = Number(raw.timestamp);
  if (Number.isFinite(seconds) && seconds > 0) message.sentAt = seconds * 1000;
  if (type === "text" && isRecord(raw.text)) {
    const body = asString(raw.text.body);
    if (body) message.text = body;
  }
  return message;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
