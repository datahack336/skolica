/**
 * Školica: OCR skenova na Google Drive-u (Google Apps Script).
 *
 * Za svaki folder lekcije pravi jedan fajl "_tekst.txt" sa tekstom svih skenova (PDF/JPG/PNG),
 * redom po imenu fajla. Ponovo ga pravi samo kad se neki sken doda ili izmeni.
 *
 * Podešavanje (jednom):
 *  1. script.google.com → Novi projekat → nalepi ovaj kod.
 *  2. Levo „Services" (+) → dodaj „Drive API" (v3), identifikator Drive.
 *  3. Pokreni funkciju obradiSve (prvi put traži dozvole), pa instalirajOkidac (na 10 minuta).
 * Skenovi ostaju na Drive-u; ništa se ne šalje van Google naloga.
 */

const KORENSKI_FOLDER = 'Školica';
const JEZIK_OCR = 'sr';           // srpski (ćirilica)
const IME_TEKSTA = '_tekst.txt';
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
  const skenovi = [];
  const fajlovi = folder.getFiles();
  while (fajlovi.hasNext()) {
    const fj = fajlovi.next();
    if (fj.getName() === IME_TEKSTA) continue;
    if (OBRADJIVI.indexOf(fj.getMimeType()) >= 0) skenovi.push(fj);
    else if (/\.(heic|heif)$/i.test(fj.getName()))
      console.warn('HEIC nije podržan za OCR, preskačem: ' + fj.getName() + ' u ' + folder.getName());
  }
  if (!skenovi.length) return;

  const postojeci = folder.getFilesByName(IME_TEKSTA);
  let tekstFajl = postojeci.hasNext() ? postojeci.next() : null;
  const najnoviji = Math.max.apply(null, skenovi.map(function (s) { return s.getLastUpdated().getTime(); }));
  if (tekstFajl && tekstFajl.getLastUpdated().getTime() > najnoviji) return; // već ažurno
  if (Date.now() - pocetak > MAX_MS) return;

  skenovi.sort(function (a, b) { return a.getName().localeCompare(b.getName(), undefined, { numeric: true }); });
  const delovi = skenovi.map(function (s) {
    return '=== ' + s.getName() + ' ===\n' + ocr_(s, folder);
  });
  const tekst = delovi.join('\n\n');
  if (tekstFajl) tekstFajl.setContent(tekst);
  else folder.createFile(IME_TEKSTA, tekst, MimeType.PLAIN_TEXT);
  console.log('Gotovo: ' + folder.getName() + ' (' + skenovi.length + ' fajl/a, ' + tekst.length + ' znakova)');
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
