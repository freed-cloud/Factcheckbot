import { describe, expect, it } from "vitest";
import { isGreetingOrHelp } from "../src/greeting";

describe("groeten en vragen om hulp herkennen", () => {
  it.each(["Hoi", "Hoi!", "hallo daar 👋", "Goedemorgen", "👍", "???", "Hoe werkt dit?", "Wat kun je?", "Bedankt!", "Oké top", "test", "Klopt dit?", "Is dit echt waar?", "Klopt dit bericht?"])(
    "'%s' is geen bewering",
    (text) => {
      expect(isGreetingOrHelp(text)).toBe(true);
    },
  );

  it.each([
    "5G verspreidt corona",
    "Corona is nep",
    "Klopt het dat 5G gevaarlijk is?",
    "Dat is niet waar",
    "Hoe werkt het vaccin echt?",
    "Is het waar dat de AOW-leeftijd omlaag gaat?",
    "شبكات الجيل الخامس تنشر كورونا",
    "Вакцини спричиняють аутизм",
    "Hallo, klopt het dat Albert Heijn morgen dicht is?",
  ])("'%s' gaat naar de AI", (text) => {
    expect(isGreetingOrHelp(text)).toBe(false);
  });
});
