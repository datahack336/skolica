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

// ---- novi tipovi pitanja ----

// "Допуни празнине": "Град {Кносос} је на {Криту}." -> [{tekst}, {odgovor}, …]
function parsirajPraznine(tekst) {
  const delovi = [];
  const re = /\{([^}]+)\}/g;
  let i = 0;
  let m;
  while ((m = re.exec(tekst))) {
    if (m.index > i) delovi.push({ tekst: tekst.slice(i, m.index) });
    delovi.push({ odgovor: m[1] });
    i = re.lastIndex;
  }
  if (i < tekst.length) delovi.push({ tekst: tekst.slice(i) });
  return delovi;
}

// "Пронађи грешку": "Крит су освојили {Дорци|Ахајци}." -> reči za dodir; greška je jedna "reč" (može više reči)
function parsirajGresku(tekst) {
  const reci = [];
  for (const deo of tekst.split(/(\{[^}]*\})/)) {
    if (!deo) continue;
    const m = deo.match(/^\{([^|}]*)\|([^}]*)\}$/);
    if (m) { reci.push({ rec: m[1], ispravno: m[2], greska: true }); continue; }
    for (const r of deo.split(/(\s+)/)) {
      if (!r) continue;
      if (/^\s+$/.test(r)) reci.push({ razmak: true });
      else if (/^[.,;:!?…“”„")]+$/.test(r) && reci.length) reci.push({ znak: r }); // interpunkcija posle greške
      else reci.push({ rec: r });
    }
  }
  return reci;
}

function istiNiz(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
function istiSkup(a, b) {
  const x = [...new Set(a)].sort();
  const y = [...new Set(b)].sort();
  return istiNiz(x, y);
}

// promešaj, ali tako da ne ostane tačan redosled (ako ima bar 2 stavke)
function promesajDrugacije(niz) {
  if (niz.length < 2) return niz.slice();
  let a;
  do { a = promesaj(niz); } while (istiNiz(a, niz));
  return a;
}

// Redni broj današnjeg dana (po lokalnom vremenu) — za "kad je pitanje poslednji put viđeno".
function danasnjiDan(sada) {
  const d = sada || new Date();
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

// Koliko je pitanje "potrebno": pogrešno > neviđeno > davno viđeno > skoro viđeno.
// stat = { videno: broj, pogresno: bool, dan: redni broj dana kad je poslednji put viđeno }
function tezinaPitanja(stat, danas) {
  if (!stat || !stat.videno) return stat && stat.pogresno ? 5 : 3;
  if (stat.pogresno) return 5;
  const proslo = Math.max(0, danas - (stat.dan || 0));
  return 0.5 + Math.min(proslo, 14) / 7; // 0.5 (danas) … 2.5 (pre 2+ nedelje)
}

// Iz fonda pitanja izvlači `broj` njih:
//  - nasumično, ali sa prednošću za pogrešna, neviđena i davno viđena pitanja;
//  - tipovi (abc / tn / upis) u istom odnosu kao u celom fondu;
//  - iz iste "grupe" (isti podatak, drugačije pitano) najviše jedno, ako može.
// pitanja: [{kljuc, tip, grupa?}], statistika: {kljuc: stat}; rnd: za testove.
function izaberiPitanja(pitanja, broj, statistika, danas, rnd) {
  rnd = rnd || Math.random;
  statistika = statistika || {};
  if (!broj || broj >= pitanja.length) return promesaj(pitanja);

  const poredak = pitanja
    .map((q) => ({ q, k: Math.pow(rnd() || 1e-9, 1 / tezinaPitanja(statistika[q.kljuc], danas)) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.q);

  // kvote po tipu: proporcionalno, ostatak ide tipovima sa najvećim razlomkom
  const poTipu = {};
  for (const q of pitanja) poTipu[q.tip] = (poTipu[q.tip] || 0) + 1;
  const kvota = {};
  const razlomci = [];
  let podeljeno = 0;
  for (const [tip, n] of Object.entries(poTipu)) {
    const tacno = (broj * n) / pitanja.length;
    kvota[tip] = Math.floor(tacno);
    podeljeno += kvota[tip];
    razlomci.push([tacno - kvota[tip], tip]);
  }
  razlomci.sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < broj - podeljeno; i++) kvota[razlomci[i % razlomci.length][1]]++;

  const izabrano = [];
  const uzeto = new Set();
  const grupe = new Set();
  const prolaz = (postujKvotu, postujGrupu) => {
    for (const q of poredak) {
      if (izabrano.length >= broj) return;
      if (uzeto.has(q)) continue;
      if (postujKvotu && !(kvota[q.tip] > 0)) continue;
      if (postujGrupu && q.grupa && grupe.has(q.grupa)) continue;
      izabrano.push(q);
      uzeto.add(q);
      kvota[q.tip]--;
      if (q.grupa) grupe.add(q.grupa);
    }
  };
  prolaz(true, true);
  prolaz(false, true);
  prolaz(false, false);
  return promesaj(izabrano);
}

if (typeof module !== 'undefined') {
  module.exports = { uCirilicu, normalizuj, bezKvacica, levenstajn, proveriUpis, promesaj, danasnjiDan, tezinaPitanja, izaberiPitanja,
    parsirajPraznine, parsirajGresku, istiNiz, istiSkup, promesajDrugacije };
}
