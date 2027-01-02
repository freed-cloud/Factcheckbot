# Taken voor de verbeter-agent (Factcheckbot)

Bovenste open taak eerst. Afgevinkt = klaar en in een pull request.

## 1. Kapot of misleidend

- [x] De eerste versie (pull request #2) kon niet samengevoegd worden door conflicten in `README.md` en `.gitignore`.
- [x] Verkeerd oordeel: schreef de AI "Klopt helemaal niet" of "Klopt deels", dan stuurde de bot "Klopt". Nu wordt de hele zin gelezen, en bij twijfel komt er geen oordeel.
- [x] Oordeel zonder bronnen: de bot stuurde dan toch "Klopt" of "Klopt niet". Nu "Niet te controleren".
- [x] De README beloofde een limiet per nummer per uur, maar die bestond niet. Nu 10 berichten per uur, aan te passen in `wrangler.jsonc`.
- [x] De bot zette zoekresultaten onder "Bronnen" waar de uitleg niet naar verwees. Nu alleen de bronnen uit de uitleg. Noemt de uitleg er geen, dan staat er "Gevonden bij het zoeken (niet genoemd in de uitleg)".
- [x] Zette de AI zelf een bronnenlijst onder de uitleg, dan telden die bronnen ook mee als bewijs. Nu alleen bronnen uit het oordeel en de uitleg.
- [x] Van een bericht boven de 2000 tekens kreeg de AI alleen het eerste deel, zonder dat de gebruiker het wist. Nu staat het erbij.
- [x] Een pagina uit het bericht zelf kon toch als bewijs onder "Bronnen" komen als de gedeelde link extra codes had (`?igsh=`, `?share=`), een mobiel adres was, of zonder https stond.
- [x] Deelde iemand een filmpje via `youtu.be/...`, dan kon datzelfde filmpje als bron terugkomen onder `youtube.com/watch?v=...`. Hetzelfde bij X (twitter.com) en Instagram (reel en p), en bij de mobiele Wikipedia. Nu niet meer.
- [ ] Korte deellinks van TikTok (`vm.tiktok.com/...`) en Facebook (`fb.watch/...`) zijn niet te herkennen zonder ze te openen. Zo'n pagina kan dus nog als bron terugkomen.

## 2. Betrouwbaarheid

- [ ] Freddy: testen met een echt WhatsApp-bericht en een echte Perplexity-sleutel. Alles is alleen getest met nagemaakte berichten.
- [x] Mislukte het versturen van het antwoord, dan kreeg de gebruiker niets. Bij een storing of drukte bij Meta probeert de bot het nu nog een keer, als daar tijd voor is. Niet als Meta niet op tijd antwoordt: dan kan het bericht dubbel aankomen.
- [x] Had Perplexity heel even een storing, dan kreeg de gebruiker meteen een excuusbericht. Nu vraagt de bot het nog een keer, binnen dezelfde 20 seconden.
- [x] Perplexity heeft het veld `preset` in oktober 2026 hernoemd naar `effort`. De oude naam werkt nog, maar is verouderd. De bot gebruikt nu `effort`. De instelling heet nog steeds `PERPLEXITY_PRESET`.
- [x] Maakte Perplexity een check niet af, dan kon de gebruiker een half antwoord krijgen. Nu een excuusbericht, met de reden in de logs.
- [x] Een spatie of regeleinde achter een geheim (snel gebeurd bij kopiëren) liet de bot stil mislukken. Die worden nu weggehaald.
- [x] Berichten in een ander schrift (Arabisch, Oekraïens) zag de bot aan voor een groet. Nu gaan ze naar de AI.
- [x] Een pagina waar de gebruiker zelf naar linkt kon als bewijs onder "Bronnen" komen. Nu niet meer.
- [x] De opdracht aan de AI vroeg niet om een vast soort bronnummers en noemde vragen ("Klopt het dat ...?") en links niet. Nu wel.
- [ ] Nakijken met een echte sleutel: volgt de AI de nieuwe opdracht (nummers als [1], vragen, links)? Alleen met nepantwoorden getest.
- [ ] Freddy: foto's met tekst eronder krijgen nu "ik kan alleen tekst checken". Moet de bot dan de tekst onder de foto controleren? Hij ziet de foto zelf niet.
- [ ] Freddy: moet de AI lange berichten helemaal krijgen in plaats van de eerste 2000 tekens? Dat kost iets meer per check.
- [x] Nam Meta een antwoord aan maar kon het daarna niet afleveren (bijvoorbeeld door een probleem met de betaalmethode), dan zag je dat nergens. Nu staat `delivery_failed` in de logs, met de foutcode en een hint.
- [x] Was de bot langer dan een dag onbereikbaar, dan deed hij daarna betaalde checks voor berichten waar hij niet meer op mag antwoorden. Nu slaat hij berichten van meer dan 24 uur oud over.
- [x] Alleen "Klopt dit?" kostte een betaalde check. Nu legt de bot meteen uit wat je moet sturen.
- [x] De bot vraagt Perplexity nu om de check niet opvraagbaar te houden (`store: false`).
- [ ] Is de bot een paar uur weg geweest, dan komt het antwoord alsnog, zonder uitleg waarom het zo laat is. Zo laten?
- [x] De tests draaien vanzelf op GitHub bij elke pull request.
- [x] Pakketten met bekende lekken bijgewerkt (alleen gereedschap voor testen en online zetten). Op 31 december weer: `ws` staat vast op een veilige versie (`overrides` in `package.json`).
- [ ] Die `overrides` kan weg zodra `wrangler` zelf een veilige `ws` gebruikt.

## 3. Afwerking

- [x] Schreef de AI "(zie [1])", dan bleef er "(zie)" in de uitleg staan. Nu valt het hele stuk weg.
- [x] Zette de AI een link tussen haakjes in de uitleg, dan bleef er "(zie" staan. Nu valt het hele stuk weg.
- [x] De link naar het portfolio in de README gaat naar freddydenhaan.com (het hoofdadres van de site).
