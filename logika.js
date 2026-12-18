// Čista logika bez DOM-a: preslovljavanje, normalizacija i provera odgovora.
// Učitava se u browseru pre app.js, a može i da se testira zasebno (tools/test_logika.js).

const LAT_DIGRAFI = [
  ['dž', 'џ'], ['lj', 'љ'], ['nj', 'њ'], ['dj', 'ђ'],
];
const LAT_SLOVA = {
  a: 'а', b: 'б', c: 'ц', č: 'ч', ć: 'ћ', d: 'д', đ: 'ђ', e: 'е', f: 'ф', g: 'г',
  h: 'х', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р',
  s: 'с', š: 'ш', t: 'т', u: 'у', v: 'в', z: 'з', ž: 'ж',
  // slova koja ne postoje u srpskoj latinici, a dete ih može otkucati
  q: 'к', w: 'в', x: 'кс', y: 'ј',
};

// Latinica -> ćirilica. Ćirilični tekst prolazi nepromenjen.
function uCirilicu(tekst) {
  let t = String(tekst).toLowerCase();
  for (const [lat, cir] of LAT_DIGRAFI) t = t.split(lat).join(cir);
  let out = '';
  for (const ch of t) out += LAT_SLOVA[ch] !== undefined ? LAT_SLOVA[ch] : ch;
  return out;
}

// Osnovna normalizacija: ćirilica, mala slova, bez interpunkcije, jedan razmak.
function normalizuj(tekst) {
  return uCirilicu(tekst)
    .replace(/[.,;:!?"'„“”‘’()\[\]{}«»…\-–—\/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Opraštanje kvačica: dete bez srpske tastature kuca c umesto č/ć, s umesto š...
function bezKvacica(tekst) {
  return tekst
    .replace(/[чћ]/g, 'ц')
    .replace(/ш/g, 'с')
    .replace(/ж/g, 'з')
    .replace(/џ/g, 'дз')
    .replace(/ђ/g, 'дј');
}

function levenstajn(a, b) {
  const A = [...a], B = [...b];
  let pre = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(
        pre[j] + 1,
        cur[j - 1] + 1,
        pre[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1),
      );
    }
    pre = cur;
  }
  return pre[B.length];
}

// Vraća { tacno: bool, tacnoIspisano: bool, ocekivano: string }.
// tacnoIspisano = false znači "prihvaćeno, ali pazi kako se piše".
function proveriUpis(unos, prihvaceno) {
  const u = normalizuj(unos);
  const lista = (prihvaceno || []).map(String);
  const ocekivano = lista[0] || '';
  if (!u) return { tacno: false, tacnoIspisano: false, ocekivano };

  for (const p of lista) {
    if (normalizuj(p) === u) return { tacno: true, tacnoIspisano: true, ocekivano: p };
  }
  const uB = bezKvacica(u);
  for (const p of lista) {
    const pB = bezKvacica(normalizuj(p));
    if (pB === uB) return { tacno: true, tacnoIspisano: false, ocekivano: p };
    if ([...pB].length >= 5 && levenstajn(pB, uB) <= 1) {
      return { tacno: true, tacnoIspisano: false, ocekivano: p };
    }
  }
  return { tacno: false, tacnoIspisano: false, ocekivano };
}

function promesaj(niz) {
  const a = niz.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

if (typeof module !== 'undefined') {
  module.exports = { uCirilicu, normalizuj, bezKvacica, levenstajn, proveriUpis, promesaj };
}
