# Taken voor de verbeter-agent (Factcheckbot)

Bovenste open taak eerst. Afgevinkt = klaar en in een pull request.

## 1. Kapot of misleidend

- [x] De eerste versie (pull request #2) kon niet samengevoegd worden door conflicten in `README.md` en `.gitignore`.
- [x] Verkeerd oordeel: schreef de AI "Klopt helemaal niet" of "Klopt deels", dan stuurde de bot "Klopt". Nu wordt de hele zin gelezen, en bij twijfel komt er geen oordeel.
- [x] Oordeel zonder bronnen: de bot stuurde dan toch "Klopt" of "Klopt niet". Nu "Niet te controleren".
- [x] De README beloofde een limiet per nummer per uur, maar die bestond niet. Nu 10 berichten per uur, aan te passen in `wrangler.jsonc`.
- [ ] Noemt de uitleg geen enkele bron, dan vult de bot aan met de eerste twee zoekresultaten. Die hoeven de uitleg niet te ondersteunen. Beter: alleen bronnen tonen waar de uitleg naar verwijst?

## 2. Betrouwbaarheid

- [ ] Freddy: testen met een echt WhatsApp-bericht en een echte Perplexity-sleutel. Alles is alleen getest met nagemaakte berichten.
- [ ] Mislukt het versturen van het antwoord, dan krijgt de gebruiker niets (alleen `reply_failed` in de logs). Een keer opnieuw proberen past alleen als het binnen de 30 seconden van Cloudflare blijft.
- [ ] De tests vanzelf laten draaien op GitHub bij elke pull request.
- [x] Pakketten met bekende lekken bijgewerkt (alleen gereedschap voor testen en online zetten).

## 3. Afwerking

- [ ] Links in de README naar `freed-cloud.github.io`: moet dat freddydenhaan.com worden?
