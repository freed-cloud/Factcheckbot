# Taken voor de verbeter-agent (Factcheckbot)

Bovenste open taak eerst. Afgevinkt = klaar en in een pull request.

## 1. Kapot of misleidend

- [x] De eerste versie (pull request #2) kon niet samengevoegd worden door conflicten in `README.md` en `.gitignore`.
- [x] Verkeerd oordeel: schreef de AI "Klopt helemaal niet" of "Klopt deels", dan stuurde de bot "Klopt". Nu wordt de hele zin gelezen, en bij twijfel komt er geen oordeel.
- [x] Oordeel zonder bronnen: de bot stuurde dan toch "Klopt" of "Klopt niet". Nu "Niet te controleren".
- [x] De README beloofde een limiet per nummer per uur, maar die bestond niet. Nu 10 berichten per uur, aan te passen in `wrangler.jsonc`.
- [x] De bot zette zoekresultaten onder "Bronnen" waar de uitleg niet naar verwees. Nu alleen de bronnen uit de uitleg. Noemt de uitleg er geen, dan staat er "Gevonden bij het zoeken (niet genoemd in de uitleg)".

## 2. Betrouwbaarheid

- [ ] Freddy: testen met een echt WhatsApp-bericht en een echte Perplexity-sleutel. Alles is alleen getest met nagemaakte berichten.
- [x] Mislukte het versturen van het antwoord, dan kreeg de gebruiker niets. Bij een storing of drukte bij Meta probeert de bot het nu nog een keer, als daar tijd voor is. Niet als Meta niet op tijd antwoordt: dan kan het bericht dubbel aankomen.
- [x] De tests draaien vanzelf op GitHub bij elke pull request.
- [x] Pakketten met bekende lekken bijgewerkt (alleen gereedschap voor testen en online zetten).

## 3. Afwerking

- [x] De link naar het portfolio in de README gaat naar freddydenhaan.com (het hoofdadres van de site).
