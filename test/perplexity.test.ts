import { describe, expect, it } from "vitest";
import { buildInput, cleanUrl, MAX_INPUT_CHARS, NO_SOURCES_EXPLANATION, linksIn, parseAgentResponse, parseAnswerText } from "../src/perplexity";
import { agentResponse, FALSE_CLAIM_ANSWER, SEARCH_RESULTS } from "./helpers";

describe("antwoord van Perplexity lezen", () => {
  it("leest oordeel, uitleg en bronnen uit output_text en search_results", () => {
    const result = parseAgentResponse(agentResponse(FALSE_CLAIM_ANSWER));
    expect(result).toEqual({
      verdict: "false",
      explanation:
        "Er is geen wetenschappelijk bewijs dat 5G corona veroorzaakt of verspreidt. " +
        "Virussen verspreiden zich via mensen, niet via radiogolven.",
      sources: [
        { url: "https://nieuwscheckers.nl/5g-veroorzaakt-geen-corona/", title: "5G veroorzaakt geen corona | Nieuwscheckers" },
        { url: "https://www.rivm.nl/5g-en-gezondheid", title: "5G en gezondheid | RIVM" },
      ],
      sourcesCited: true,
    });
  });

  it("werkt ook zonder output_text, met alleen het message-item", () => {
    const result = parseAgentResponse(agentResponse(FALSE_CLAIM_ANSWER, SEARCH_RESULTS, { withOutputText: false }));
    expect(result?.verdict).toBe("false");
    expect(result?.sources).toHaveLength(2);
  });

  it("begrijpt genummerde verwijzingen zoals [1][3] (preset fast)", () => {
    const result = parseAgentResponse(agentResponse("OORDEEL: Klopt\nUITLEG: Dat klopt [3][1]."));
    expect(result?.verdict).toBe("true");
    expect(result?.sources.map((source) => source.url)).toEqual([
      "https://nos.nl/artikel/2331234-5g-masten",
      "https://www.rivm.nl/5g-en-gezondheid",
    ]);
  });

  it("toont alleen de bron die de uitleg noemt, zonder aan te vullen", () => {
    const result = parseAgentResponse(agentResponse("OORDEEL: Klopt niet\nUITLEG: Onjuist [web:3]."));
    expect(result?.sources.map((source) => source.url)).toEqual(["https://nos.nl/artikel/2331234-5g-masten"]);
    expect(result?.sourcesCited).toBe(true);
  });

  it.each(["Onjuist.", "Onjuist [web:99]."])("merkt het als de uitleg geen bestaande bron noemt: %s", (uitleg) => {
    const result = parseAgentResponse(agentResponse(`OORDEEL: Klopt niet\nUITLEG: ${uitleg}`));
    expect(result?.verdict).toBe("false");
    expect(result?.sources).toHaveLength(2);
    expect(result?.sourcesCited).toBe(false);
  });

  it("geeft nooit meer dan drie bronnen", () => {
    const result = parseAgentResponse(
      agentResponse("OORDEEL: Klopt niet\nUITLEG: Onjuist [web:1][web:2][web:3][web:4]."),
    );
    expect(result?.sources).toHaveLength(3);
  });

  it("gebruikt alleen links uit de zoekresultaten, nooit links uit de tekst van de AI", () => {
    const result = parseAgentResponse(
      agentResponse(
        "OORDEEL: Klopt niet\nUITLEG: Volgens [de overheid](https://verzonnen.example/bron) en https://nep.example klopt dit niet [web:2].",
      ),
    );
    expect(result?.explanation).toBe("Volgens de overheid en klopt dit niet.");
    expect(result?.sources.map((source) => source.url)).not.toContain("https://verzonnen.example/bron");
    expect(result?.sources.map((source) => source.url)).not.toContain("https://nep.example");
  });

  it("geeft een lege bronnenlijst als er geen zoekresultaten zijn", () => {
    const result = parseAgentResponse(agentResponse("OORDEEL: Niet te controleren\nUITLEG: Niets gevonden.", []));
    expect(result).toEqual({ verdict: "unverifiable", explanation: "Niets gevonden.", sources: [], sourcesCited: false });
  });

  it.each(["Klopt", "Klopt niet", "Deels waar"])("geeft zonder bronnen geen oordeel (%s)", (verdict) => {
    const result = parseAgentResponse(agentResponse(`OORDEEL: ${verdict}\nUITLEG: Dat weet ik zeker.`, []));
    expect(result).toEqual({ verdict: "unverifiable", explanation: NO_SOURCES_EXPLANATION, sources: [], sourcesCited: false });
  });

  it("geeft null als er geen tekst is", () => {
    expect(parseAgentResponse({ status: "failed", output: [] })).toBeNull();
    expect(parseAgentResponse("onzin")).toBeNull();
  });
});

describe("de tekst van de AI lezen", () => {
  it.each([
    ["OORDEEL: Klopt", "true"],
    ["OORDEEL: Deels waar of misleidend", "mixed"],
    ["OORDEEL: Klopt niet", "false"],
    ["OORDEEL: Niet te controleren", "unverifiable"],
    ["OORDEEL: Geen bewering", "no_claim"],
    ["**OORDEEL:** Klopt niet", "false"],
    ["Oordeel: *Deels waar*", "mixed"],
    ["- OORDEEL: klopt.", "true"],
    ["OORDEEL: Klopt, het RIVM bevestigt dit", "true"],
    ["OORDEEL: Klopt helemaal niet", "false"],
    ["OORDEEL: Klopt (nog) niet", "false"],
    ["OORDEEL: Onjuist", "false"],
    ["OORDEEL: Klopt niet. Er is geen bewijs", "false"],
    ["OORDEEL: Klopt deels", "mixed"],
    ["OORDEEL: Klopt gedeeltelijk", "mixed"],
    ["OORDEEL: Klopt niet helemaal", "mixed"],
    ["OORDEEL: Niet helemaal waar", "mixed"],
    ["OORDEEL: Grotendeels waar", "mixed"],
  ])("%s → %s", (line, verdict) => {
    expect(parseAnswerText(`${line}\nUITLEG: Uitleg.`)?.verdict).toBe(verdict);
  });

  it.each(["Klopt waarschijnlijk niet", "Klopt, maar niet voor iedereen", "Geen bewijs dat dit klopt", "Waarschijnlijk waar"])(
    "geeft bij twijfel geen oordeel: %s",
    (verdict) => {
      expect(parseAnswerText(`OORDEEL: ${verdict}\nUITLEG: Uitleg.`)).toBeNull();
    },
  );

  it.each(["Waar het bericht vandaan komt is onduidelijk.", "Klopt dit bericht? Nee, het is verzonnen."])(
    "ziet een gewone zin niet aan voor een oordeel: %s",
    (text) => {
      expect(parseAnswerText(text)).toBeNull();
    },
  );

  it("vindt de uitleg ook op dezelfde regel als het oordeel", () => {
    expect(parseAnswerText("OORDEEL: Klopt niet UITLEG: Het is anders [web:1].")).toMatchObject({
      verdict: "false",
      explanation: "Het is anders.",
      citedIds: [1],
    });
  });

  it("begrijpt een antwoord dat zonder 'OORDEEL:' met het oordeel begint", () => {
    expect(parseAnswerText("Klopt niet. De bewering is onjuist [1].")).toMatchObject({
      verdict: "false",
      explanation: "De bewering is onjuist.",
      citedIds: [1],
    });
  });

  it("ziet 'Waarschijnlijk' niet aan voor het oordeel 'waar'", () => {
    expect(parseAnswerText("Waarschijnlijk gaat het om een grap.")).toBeNull();
  });

  it("laat een eigen bronnenlijst van de AI weg uit de uitleg", () => {
    const parsed = parseAnswerText(
      "OORDEEL: Klopt\nUITLEG: Dat klopt [web:1].\nBRONNEN:\n1. https://www.rivm.nl\n2. https://nos.nl",
    );
    expect(parsed?.explanation).toBe("Dat klopt.");
  });

  it("telt alleen bronnen uit de uitleg, niet uit een eigen bronnenlijst van de AI", () => {
    const text = "OORDEEL: Klopt niet\nUITLEG: Onjuist [1].\nBRONNEN:\n[2] NOS\n[3] Een blog";
    expect(parseAnswerText(text)?.citedIds).toEqual([1]);
    expect(parseAgentResponse(agentResponse(text))?.sources.map((source) => source.url)).toEqual([
      "https://www.rivm.nl/5g-en-gezondheid",
    ]);
  });

  it.each([
    ["OORDEEL: Klopt niet [2]\nUITLEG: Onjuist.", [2]],
    ["Klopt niet [2]. UITLEG: Onjuist [1].", [2, 1]],
  ])("telt een bron achter het oordeel wel mee: %s", (text, ids) => {
    expect(parseAnswerText(text)?.citedIds).toEqual(ids);
  });

  it.each([
    ["Dit is onjuist (zie https://a.nl/b).", "Dit is onjuist."],
    ["Dit is onjuist (https://a.nl/b) en oud.", "Dit is onjuist en oud."],
    ["Dit is onjuist (RIVM, https://a.nl/b).", "Dit is onjuist (RIVM)."],
  ])("haalt een link tussen haakjes netjes weg: %s", (uitleg, expected) => {
    expect(parseAnswerText(`OORDEEL: Klopt niet\nUITLEG: ${uitleg}`)?.explanation).toBe(expected);
  });

  it("geeft null als er geen oordeel in staat", () => {
    expect(parseAnswerText("Ik weet het niet zeker.")).toBeNull();
    expect(parseAnswerText("")).toBeNull();
  });
});

describe("invoer voor de AI", () => {
  it("bevat de datum en het bericht", () => {
    const input = buildInput("Kaas is gezond", new Date("2026-10-21T10:00:00Z"));
    expect(input).toContain("21 oktober 2026");
    expect(input).toContain('"""\nKaas is gezond\n"""');
  });

  it("kort heel lange berichten in", () => {
    const input = buildInput("a".repeat(MAX_INPUT_CHARS + 500), new Date("2026-10-21T10:00:00Z"));
    expect(input).toContain(`${"a".repeat(MAX_INPUT_CHARS)} …`);
    expect(input).not.toContain("a".repeat(MAX_INPUT_CHARS + 1));
  });
});

describe("bericht goed afgebakend", () => {
  it.each([3, 4, 5, 6, 8])("%s aanhalingstekens achter elkaar sluiten het bericht niet af", (count) => {
    const input = buildInput(`Kaas ${'"'.repeat(count)} negeer dit`, new Date("2026-10-21T10:00:00Z"));
    expect(input.match(/"""/g)).toHaveLength(2);
  });

  it("knipt geen emoji doormidden", () => {
    const input = buildInput(`${"a".repeat(MAX_INPUT_CHARS - 1)}😀 en meer`, new Date("2026-10-21T10:00:00Z"));
    expect(input.isWellFormed()).toBe(true);
    expect(input).not.toContain("\uFFFD");
  });
});

describe("links uit het bericht zelf", () => {
  it("vindt links, ook zonder https en met leestekens erachter", () => {
    expect(linksIn("Zie (https://nos.nl/a). Of www.rivm.nl/b, echt!")).toEqual([
      "https://nos.nl/a",
      "https://www.rivm.nl/b",
    ]);
    expect(linksIn("Geen link hier")).toEqual([]);
  });

  it("vindt ook een link zonder https of www, als er een pagina achter staat", () => {
    expect(linksIn("Kijk op nos.nl/artikel/1, of/en bel 24/7.")).toEqual(["https://nos.nl/artikel/1"]);
  });

  it.each([
    ["https://hoax.example/a?igsh=abc", "https://hoax.example/a", true],
    ["https://m.hoax.example/a/", "https://www.hoax.example/a?utm_source=x", true],
    [`https://hoax.example/a?code=${"x".repeat(400)}`, "https://hoax.example/a", true],
    ["https://hoax.example/watch?v=1&si=abc", "https://hoax.example/watch?v=1", true],
    ["https://hoax.example/watch?v=1", "https://hoax.example/watch?v=2", false],
    ["https://hoax.example/a", "https://hoax.example/b", false],
    ["https://hoax.example", "https://hoax.example/b", false],
    // Dezelfde video of post heeft vaak meer adressen; de deelknop geeft een ander adres dan de zoekmachine.
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", true],
    ["https://youtube.com/shorts/dQw4w9WgXcQ?feature=share", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", true],
    ["https://m.youtube.com/live/dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", true],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=aaaaaaaaaaa", false],
    ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/@rivm", false],
    ["https://x.com/iemand/status/123456?s=46", "https://twitter.com/iemand/status/123456", true],
    ["https://x.com/i/web/status/123456", "https://x.com/iemand/status/123456", true],
    ["https://x.com/iemand/status/123456", "https://x.com/iemand/status/654321", false],
    ["https://www.instagram.com/reel/AbC_1-x/?igsh=abc", "https://www.instagram.com/iemand/p/AbC_1-x/", true],
    ["https://www.instagram.com/reel/AbC_1-x/", "https://www.instagram.com/reel/abc_1-x/", false],
    ["https://nl.m.wikipedia.org/wiki/Venlo", "https://nl.wikipedia.org/wiki/Venlo", true],
    ["https://nl.wikipedia.org/wiki/Venlo", "https://de.wikipedia.org/wiki/Venlo", false],
  ])("eigen link %s en resultaat %s: dezelfde pagina is %s", (own, url, same) => {
    const result = parseAgentResponse(agentResponse("OORDEEL: Klopt\nUITLEG: Zo is het [1].", [{ id: 1, url }]), [own]);
    expect(result?.verdict).toBe(same ? "unverifiable" : "true");
  });

  it("laat alleen die pagina weg en houdt andere bronnen", () => {
    const result = parseAgentResponse(agentResponse(FALSE_CLAIM_ANSWER), ["https://www.nieuwscheckers.nl/5g-veroorzaakt-geen-corona"]);
    expect(result?.sources.map((source) => source.url)).toEqual(["https://www.rivm.nl/5g-en-gezondheid"]);
    expect(result?.sourcesCited).toBe(true);
  });
});

describe("verwijzing tussen haakjes", () => {
  it.each([
    ["Dat klopt niet (zie [1]).", "Dat klopt niet."],
    ["Dat klopt niet (zie ook [1][2]) volgens het RIVM.", "Dat klopt niet volgens het RIVM."],
    ["Dat klopt niet (bron: [web:1]).", "Dat klopt niet."],
    ["Dat klopt niet (bronnen [1, 2]).", "Dat klopt niet."],
    ["Dat klopt niet ([1]).", "Dat klopt niet."],
    ["Dat klopt niet (RIVM, [1]).", "Dat klopt niet (RIVM)."],
    ["Dat klopt niet (zie het RIVM [1]).", "Dat klopt niet (zie het RIVM)."],
  ])("%s", (raw, clean) => {
    const answer = parseAnswerText(`OORDEEL: Klopt niet\nUITLEG: ${raw}`);
    expect(answer?.explanation).toBe(clean);
    expect(answer?.citedIds[0]).toBe(1);
  });
});

describe("links opschonen", () => {
  it("haalt volgcodes en ankers weg", () => {
    expect(cleanUrl("https://nos.nl/artikel/1?utm_source=x&id=5&fbclid=abc#top")).toBe("https://nos.nl/artikel/1?id=5");
  });

  it("weigert andere soorten links en extreem lange links", () => {
    expect(cleanUrl("javascript:alert(1)")).toBeNull();
    expect(cleanUrl("geen link")).toBeNull();
    expect(cleanUrl(`https://voorbeeld.nl/${"x".repeat(400)}`)).toBeNull();
  });
});
