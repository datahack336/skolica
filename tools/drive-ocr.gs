/**
 * Školica: OCR skenova na Google Drive-u (Google Apps Script).
 *
 * Svaki novi sken (PDF/JPG/PNG) pretvara u tekst: pored "sken.pdf" nastaje "sken.txt".
 * Obrađuje samo nove ili izmenjene skenove; već pretvoreni se preskaču.
 *
 * Podešavanje (jednom):
 *  1. script.google.com → Novi projekat → nalepi ovaj kod.
 *  2. Levo „Services" (+) → dodaj „Drive API" (v3), identifikator Drive.
 *  3. Pokreni funkciju obradiSve (prvi put traži dozvole), pa instalirajOkidac (na 10 minuta).
 * Skenovi ostaju na Drive-u; ništa se ne šalje van Google naloga.
 */

const KORENSKI_FOLDER = 'Školica';
const JEZIK_OCR = 'sr';           // srpski (ćirilica)
const STARI_ZBIRNI = '_tekst.txt'; // nastao u prvoj verziji skripta; ne pravi se više
const MAX_MS = 5 * 60 * 1000;     // Apps Script staje posle 6 min; stajemo ranije
const OBRADJIVI = ['application/pdf', 'image/jpeg', 'image/png'];

function obradiSve() {
  const pocetak = Date.now();
  const koreni = DriveApp.getFoldersByName(KORENSKI_FOLDER);
  if (!koreni.hasNext()) throw new Error('Nema foldera ' + KORENSKI_FOLDER);
  obidji_(koreni.next(), pocetak);
}

function obidji_(folder, pocetak) {
  if (Date.now() - pocetak > MAX_MS) return;
  const podfolderi = folder.getFolders();
  while (podfolderi.hasNext()) {
    const f = podfolderi.next();
    if (f.getName().charAt(0) === '_') continue;
    obidji_(f, pocetak);
  }
  obradiFolder_(folder, pocetak);
}

function obradiFolder_(folder, pocetak) {
  const sadrzaj = [];
  const fajlovi = folder.getFiles();
  while (fajlovi.hasNext()) sadrzaj.push(fajlovi.next());

  const tekstovi = {}; // ime teksta → vreme poslednje izmene
  let stariTekst = 0;  // stariji zbirni _tekst.txt (jedan fajl za celu lekciju)
  sadrzaj.forEach(function (f) {
    if (f.getName() === STARI_ZBIRNI) stariTekst = f.getLastUpdated().getTime();
    else if (/\.txt$/i.test(f.getName())) tekstovi[f.getName()] = f.getLastUpdated().getTime();
  });

  sadrzaj.forEach(function (sken) {
    if (OBRADJIVI.indexOf(sken.getMimeType()) < 0) {
      if (/\.(heic|heif)$/i.test(sken.getName()))
        console.warn('HEIC nije podržan za OCR, preskačem: ' + sken.getName() + ' u ' + folder.getName());
      return;
    }
    const izmenjen = sken.getLastUpdated().getTime();
    const imeTeksta = sken.getName().replace(/\.[^.]+$/, '') + '.txt';
    if (tekstovi[imeTeksta] > izmenjen) return; // već pretvoren
    if (stariTekst > izmenjen) return;          // pokriva ga stariji zbirni fajl
    if (Date.now() - pocetak > MAX_MS) return;  // nastavlja pri sledećem pokretanju

    const tekst = ocr_(sken, folder);
    const postojeci = folder.getFilesByName(imeTeksta);
    if (postojeci.hasNext()) postojeci.next().setContent(tekst);
    else folder.createFile(imeTeksta, tekst, MimeType.PLAIN_TEXT);
    console.log('Gotovo: ' + folder.getName() + ' / ' + sken.getName() + ' (' + tekst.length + ' znakova)');
  });
}

// Pretvara sken u privremeni Google Doc (tu radi OCR), uzima tekst, pa doc baci u kantu.
function ocr_(fajl, folder) {
  const doc = Drive.Files.create(
    { name: 'ocr-privremeno ' + fajl.getName(), mimeType: 'application/vnd.google-apps.document', parents: [folder.getId()] },
    fajl.getBlob(),
    { ocrLanguage: JEZIK_OCR }
  );
  try {
    return DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    DriveApp.getFileById(doc.id).setTrashed(true);
  }
}

function instalirajOkidac() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('obradiSve').timeBased().everyMinutes(10).create();
}

function ukloniOkidac() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
}
