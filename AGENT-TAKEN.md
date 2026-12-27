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
- [x] Perplexity heeft het veld `preset` in oktober 2026 hernoemd naar `effort`. De oude naam werkt nog, maar is verouderd. De bot gebruikt nu `effort`. De instelling heet nog steeds `PERPLEXITY_PRESET`.
- [x] Maakte Perplexity een check niet af, dan kon de gebruiker een half antwoord krijgen. Nu een excuusbericht, met de reden in de logs.
- [x] Een spatie of regeleinde achter een geheim (snel gebeurd bij kopiëren) liet de bot stil mislukken. Die worden nu weggehaald.
- [x] Berichten in een ander schrift (Arabisch, Oekraïens) zag de bot aan voor een groet. Nu gaan ze naar de AI.
- [x] Een pagina waar de gebruiker zelf naar linkt kon als bewijs onder "Bronnen" komen. Nu niet meer.
- [x] De opdracht aan de AI vroeg niet om een vast soort bronnummers en noemde vragen ("Klopt het dat ...?") en links niet. Nu wel.
- [ ] Nakijken met een echte sleutel: volgt de AI de nieuwe opdracht (nummers als [1], vragen, links)? Alleen met nepantwoorden getest.
- [ ] Freddy: foto's met tekst eronder krijgen nu "ik kan alleen tekst checken". Moet de bot dan de tekst onder de foto controleren? Hij ziet de foto zelf niet.
- [x] De tests draaien vanzelf op GitHub bij elke pull request.
- [x] Pakketten met bekende lekken bijgewerkt (alleen gereedschap voor testen en online zetten).

## 3. Afwerking

- [x] De link naar het portfolio in de README gaat naar freddydenhaan.com (het hoofdadres van de site).
