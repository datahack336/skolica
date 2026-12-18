# Školica — aplikacija za propitivanje dece

Statična web aplikacija (bez framework-a, bez build koraka) koju deca (2. i 5. razred) otvaraju na iPadu
kao „aplikaciju na početnom ekranu". Pitanja se prave **unapred** iz skeniranih stranica udžbenika
koje roditelj drži u Google Drive-u. Sav sadržaj koji deca vide je na **ćirilici**.

## Struktura
- `index.html`, `style.css`, `app.js` — ekrani: profil → predmet → lekcije (više njih) → kviz → rezultat
- `logika.js` — preslovljavanje, normalizacija i provera upisanih odgovora (bez DOM-a)
- `sw.js` — keš za rad bez interneta. **Povećaj `KES` verziju** kad menjaš `app.js`/`style.css`/`logika.js`.
- `data/index.json` — profili → predmeti → lekcije (sa putanjom do fajla i `brojPitanja`)
- `data/<profil>/<predmet>/<lekcija>.json` — pitanja jedne lekcije
- `data/manifest.json` — koje Drive lekcije su već obrađene (Drive ID foldera → `modifiedTime`, putanja)
- `tools/proveri.py` — provera podataka; `tools/test_logika.js` — testovi logike

Lokalno pokretanje: `python3 -m http.server 8000` → http://localhost:8000
Testovi logike: `cat logika.js tools/test_logika.js | osascript -l JavaScript -`
Provera podataka: `python3 tools/proveri.py`

## Google Drive
```
Školica/
  <Nadimak> - <N>. razred/        → profil (razred određuje težinu pitanja)
    <Predmet>/                     → predmet
      <NN> <Naziv lekcije>/        → lekcija; skenovi su slike (jpg/png/heic) ili PDF
```
Profili: **Ogi – 2. razred**, **Dunja – 5. razred** (folder `My Drive/Školica`, lokalno i u
`~/Library/CloudStorage/GoogleDrive-*/My Drive/Školica`). Predmeti su već napravljeni; roditelj dodaje foldere lekcija.
U `index.json` ulaze samo predmeti koji imaju bar jednu lekciju.

Imena foldera mogu biti latinicom; u aplikaciji se prikazuju **ćirilicom** (pažljivo preslovi,
strane reči i skraćenice proveri). Broj ispred naziva lekcije određuje redosled i ne prikazuje se.

## Postupak „obradi nove lekcije"
1. Nađi folder `Školica` (`search_files`), pa prođi kroz podfoldere: profili → predmeti → lekcije.
2. Uporedi sa `data/manifest.json`: obrađuj samo lekcije kojih nema ili čiji su fajlovi menjani
   posle zabeleženog `modifiedTime`. Spisak nađenih novih/izmenjenih lekcija pokaži pre obrade.
3. Preuzmi skenove (`download_file_content`) u scratchpad (nikad u projekat) i pročitaj ih kao slike, redom po imenu.
   Za PDF: `read_file_content` daje samo prvih 80 strana.
4. Napravi **fond pitanja** **isključivo iz sadržaja skeniranih stranica** (ništa izmišljeno van lekcije).
   Kviz iz fonda svaki put izvlači 10 ili 20 pitanja (`izaberiPitanja` u `logika.js`: prednost imaju pogrešna,
   neviđena i davno viđena; tipovi u istom odnosu kao u fondu), pa veći fond znači više raznolikosti:
   - **2. razred:** 20–25 pitanja; kratke, jasne rečenice; ~40% ABC (3 ponuđena), ~40% tačno/netačno,
     ~20% upis sa odgovorom od 1–2 reči. Bez trik-pitanja i dvostrukih negacija.
   - **5. razred:** 35–40 pitanja; pojmovi, godine, ličnosti, uzroci i posledice, poređenja;
     ~45% ABC (4 ponuđena), ~25% tačno/netačno, ~30% upis.
   - Pokrij celu lekciju ravnomerno (i okvire „Сазнај више", rukom pisane beleške), bez sitničavih pitanja.
   - Ako dva pitanja proveravaju isti podatak ili jedno odaje odgovor na drugo (npr. u objašnjenju),
     daj im isto polje `"grupa"` (ASCII, npr. `"dorci"`): u kviz ulazi najviše jedno, a u kartice samo prvo.
   - Pitanje mora da ima smisla samo za sebe (bez „na slici", „u tekstu iznad").
   - Kod **upisa**: odgovor koji se jednoznačno proverava. U `prihvaceno` stavi sve razumne varijante
     (jednina/množina, ijekavski oblik, sinonim iz udžbenika, broj kao cifra). Prvi element je „glavni" odgovor.
     Ne treba dodavati latinične ni varijante bez kvačica: aplikacija to sama prepoznaje.
   - Kod **ABC**: netačni odgovori su uverljivi, slične dužine kao tačan; tačan odgovor nije uvek na istom mestu.
   - `objasnjenje`: jedna kratka rečenica iz udžbenika koja objašnjava tačan odgovor.
5. Upiši fajl lekcije (format ispod), dopuni `data/index.json` (novi profil/predmet ako treba; `id`-jevi su
   ASCII malim slovima sa crticama, npr. `priroda-i-drustvo`, `03-biljke`), i `data/manifest.json`.
6. Pokreni `python3 tools/proveri.py` — mora proći bez grešaka.
7. Pokaži roditelju pregled pitanja (tabela: tip, pitanje, tačan odgovor) i sačekaj potvrdu.
   Tek posle potvrde: commit i push (objavljivanje na GitHub Pages).

**Engleski jezik:** uputstva i pitanja na srpskom (ćirilica), a engleske reči/rečenice ostaju na engleskom;
`prihvaceno` sadrži engleski odgovor (bez preslovljavanja). `proveri.py` tu ne upozorava na latinicu.

Primeri lekcija označeni „(пример)" (`data/ogi/…`, `data/dunja/…`) služe za probu;
ukloni ih iz `index.json` i sa diska kad stignu prave lekcije za taj profil.

## Format lekcije
```json
{ "lekcija": "Биљке", "predmet": "Природа и друштво", "izvor": "стр. 12–15",
  "pitanja": [
    {"id":"q1","tip":"abc","pitanje":"…","ponudjeno":["…","…","…"],"tacno":1,"objasnjenje":"…"},
    {"id":"q2","tip":"tn","pitanje":"…","tacno":true,"objasnjenje":"…"},
    {"id":"q3","tip":"upis","pitanje":"…","prihvaceno":["корен","корјен"],"objasnjenje":"…"}
  ]}
```
`id` pitanja se **ne menja** kad se lekcija ponovo obrađuje, ako je pitanje isto (napredak deteta je vezan za njega).
Pitanja se prikazuju i kao **kartice za učenje** (pitanje → odgovor + `objasnjenje`), pa pitanje i
objašnjenje moraju da imaju smisla i bez ponuđenih odgovora.

## Napredak (localStorage, ključ `skolica:<profil>`)
`lekcije` (najbolji rezultat po lekciji), `pogresna` (ključevi `predmet/lekcija/qid`), `pitanja`
(`{v: koliko puta viđeno, d: dan}` — za izbor pitanja), `dnevno` (`{dan, niz}` — dnevno ponavljanje
iz već rađenih lekcija, svih predmeta: 5 pitanja za 2. razred, 8 za 5.).

## Izgled: „školska sveska"
Predmeti su stvari sa đačkog stola, ne kartice: profil i predmet su **sveske** (korice u boji + etiketa
„Име/Разред", „Предмет"), lekcije i pitanja su **list sa crvenom marginom**, kartice za učenje su
**kartončići**, dnevno ponavljanje je **žuti papirić**. Paleta: папир `#f7fafd` (kockice `#d9e5f1`),
мастило `#1e2a5a` za tekst, crvena olovka `#d7263d` (ocene, ispravke), marker `#ffe14d` (izbor, naglasak),
zelena `#1e9e5a` (tačno). Font je **Andika** (`fonts/`, OFL); kurziv = „rukopis" sa srpskim pisanim
slovima (`lang="sr-Cyrl"`). Rezultat je školska **ocena 2–5** crvenom olovkom (`ocenaZa`, `ocenaSvg`);
ispod 45% nema ocene. Bez VELIKIH slova na oznakama i bez dekorativnih animacija — pokret samo
kao odgovor na radnju deteta (jedini izuzetak: ocena koja se „ispiše").

## Pravila
- Skenovi i slike iz udžbenika **ne ulaze u repozitorijum** (javan je; autorska prava). Samo tekst pitanja.
- Samo nadimci dece, bez prezimena i drugih ličnih podataka.
