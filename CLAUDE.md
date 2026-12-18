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
   - **2. razred:** 20–25 pitanja; kratke, jasne rečenice; ~35% ABC (3 ponuđena), ~35% tačno/netačno,
     ~15% upis sa odgovorom od 1–2 reči, ~15% novih tipova (redosled od 3 stavke, praznine sa 1 rečju,
     pronađi grešku). Bez trik-pitanja i dvostrukih negacija; bez „više tačnih".
   - **5. razred:** 40–50 pitanja; pojmovi, godine, ličnosti, uzroci i posledice, poređenja;
     ~35% ABC (4 ponuđena), ~20% tačno/netačno, ~25% upis, ~20% novih tipova (svaki od 4 bar 2 puta).
   - **Redosled:** hronologija, tok događaja, koraci procesa (3–5 stavki, kratke, bez godina koje odaju odgovor).
   - **Više tačnih:** 4–5 ponuđenih, 2–3 tačna; netačni su uverljivi.
   - **Praznine:** rečenica iz udžbenika sa 1–3 praznine + isto toliko uverljivih reči viška (isti oblik/padež).
   - **Pronađi grešku:** tačna rečenica iz udžbenika u kojoj je tačno jedan podatak zamenjen pogrešnim.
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

### Štedljivo i bez roditeljevog pregleda (važi kad se dodaju samo lekcije, bez izmene koda)
Cilj: što manje tokena i da roditelj ne mora da prolazi kroz pitanja. Pravila sadržaja iz postupka iznad
(tipovi, grupe, format, broj pitanja) i dalje važe. Roditeljev zahtev „obradi …" je i dozvola da se posle
provera objavi (commit + push); ne čekaj potvrdu pregleda.

**Izvor je tekst, ne slike.** Google Apps Script (`tools/drive-ocr.gs`, na roditeljevom Google nalogu) u svakom
folderu lekcije pravi `<ime skena>.txt` pored svakog novog skena (OCR); stariji lekcije imaju jedan zbirni
`_tekst.txt` (zaglavlje `=== fajl ===` po skenu).
1. Čitaj sve `.txt` u folderu lekcije (redom po imenu) iz lokalnog Drive foldera (`~/Library/CloudStorage/GoogleDrive-*/My Drive/Školica/...`),
   bez Drive pretrage. Roditelj može da navede putanju („Dunja / Istorija / 05 Rim"); ako je ne navede,
   nove lekcije nađi poređenjem foldera sa `data/manifest.json` (lokalni `find`, ne Drive API).
   Ako neki sken nema `.txt` (a nema ni `_tekst.txt`) ili je stariji od skena, OCR još nije gotov: reci to i stani.
2. OCR greške popravljaj iz konteksta: reč prelomljena crticom („Сун- чевог"), pogrešno slovo („ПЕРИС"),
   latinično „C" u „°C", razmaci u reči. Tekst iz dve kolone i iz slika/dijagrama može biti pomešan.
3. **Sken (sliku/PDF) otvori samo** za stranu gde tekst deluje nepotpuno, broj/godina/ime je sumnjivo
   ili ne štima, ili se bez slike ne razume pitanje (karte, tabele, dijagrami). Ne čitaj ceo sken.
4. Napravi pitanja po pravilima iznad; fajl lekcije piši jednom, direktno (bez pomoćnih skripti),
   popravke radi uz `Edit`. `id`-jevi se ne menjaju kad se lekcija ponovo obrađuje.
5. **Provera činjenica i doslednosti (obavezno, pre `proveri.py`):** za svako pitanje proveri
   - da tačan odgovor stvarno piše u tekstu lekcije, i da se godine, brojevi, imena i redosled slažu
     sa tekstom i sa opštim znanjem;
   - da pitanja ne protivreče jedno drugom i da jedno ne odaje odgovor na drugo (inače `grupa`);
   - da su netačni ponuđeni odgovori zaista netačni i da je tačan među ponuđenima;
   - da su `prihvaceno` varijante ispravne.
6. **Pravila kad nisi siguran:**
   - očigledna OCR greška: ispravi iz konteksta; ako ne možeš pouzdano, otvori taj deo skena;
   - udžbenik se razlikuje od tvog znanja: **udžbenik je izvor**, pitanje ostaje po udžbeniku
     (deca uče iz njega); ako je udžbenik unutra nedosledan (npr. dijagram 30–100 km, tekst 30–70 km), drži se teksta;
   - ne možeš da utvrdiš šta je tačno: izbaci pitanje (bolje manje pitanja nego jedno pogrešno);
   - sve što si menjao ili izbacio navedi kratko u poruci commita.
7. Bez testiranja u pregledaču (Chrome, slike ekrana, auto-play): dovoljan je `proveri.py`.
   Pregledač samo kad se menja `app.js`/`style.css`/`logika.js` ili roditelj traži.
8. Posle push-a jedna provera da je Pages izgrađen i da nova lekcija vraća 200.
9. U odgovoru roditelju samo kratak zbir: broj pitanja po tipu, šta je izostavljeno/izmenjeno i zašto.
   Tabelu sa pitanjima samo ako je roditelj traži.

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
    {"id":"q3","tip":"upis","pitanje":"…","prihvaceno":["корен","корјен"],"objasnjenje":"…"},
    {"id":"q4","tip":"vise","pitanje":"…","ponudjeno":["…","…","…","…"],"tacni":[0,2],"objasnjenje":"…"},
    {"id":"q5","tip":"redosled","pitanje":"Поређај …","stavke":["прво","друго","треће"],"objasnjenje":"…"},
    {"id":"q6","tip":"praznine","pitanje":"Допуни реченицу.","tekst":"Биљка воду упија {кореном}.","visak":["листом"],"objasnjenje":"…"},
    {"id":"q7","tip":"greska","pitanje":"Пронађи грешку у реченици.","tekst":"Лист је {браон|зелен}.","objasnjenje":"…"}
  ]}
```
`stavke` su u tačnom redosledu (aplikacija ih meša); u `tekst` praznina je `{реч}`, a greška `{погрешно|тачно}`.
`id` pitanja se **ne menja** kad se lekcija ponovo obrađuje, ako je pitanje isto (napredak deteta je vezan za njega).
Pitanja se prikazuju i kao **kartice za učenje** (pitanje → odgovor + `objasnjenje`), pa pitanje i
objašnjenje moraju da imaju smisla i bez ponuđenih odgovora.

## Napredak (localStorage, ključ `skolica:<profil>`)
`lekcije` (najbolji rezultat po lekciji), `pogresna` (ključevi `predmet/lekcija/qid`), `pitanja`
(`{v: koliko puta viđeno, d: dan}` — za izbor pitanja), `dnevno` (`{dan, niz}` — dnevno ponavljanje
iz već rađenih lekcija, svih predmeta: 5 pitanja za 2. razred, 8 za 5.).

## Izgled: moderan, svetao (uzor: čisti sajtovi kao Airbnb, prilagođeno deci)
Bela površina, mnogo prostora, jedna jaka boja po detetu (`--boja`, iz `index.json`) za glavna dugmad.
Profili i predmeti su **pločice sa velikom „slikom"** (pastelna boja predmeta + krupan emoji) i kratkim opisom
ispod; lekcije su redovi sa tankim okvirom (izabrana = okvir i pozadina u boji predmeta); donja traka sa
akcijom (broj pitanja + „Крени"); povratna informacija je donji list. Font je **Onest** (`fonts/`, OFL,
varijabilan 400–800). Tekst `#222`, sporedni `#6a6a6a`, linije `#ddd`/`#ebebeb`, zelena `#17a05d`, crvena `#e0383e`.
Rezultat je školska **ocena 2–5** u obojenom krugu (`ocenaZa`); ispod 45% nema ocene.
Bez VELIKIH slova na oznakama i bez dekorativnih animacija — pokret samo kao odgovor na dodir.

## Pravila
- Skenovi i slike iz udžbenika **ne ulaze u repozitorijum** (javan je; autorska prava). Samo tekst pitanja.
- Samo nadimci dece, bez prezimena i drugih ličnih podataka.
