// Školica — ekrani i tok propitivanja. Logika provere je u logika.js.
'use strict';

const stanje = {
  index: null,
  profil: null,
  predmet: null,
  izabrane: new Set(), // id-jevi lekcija
  broj: 10,            // 10 | 20 | 0 (= sva)
  kviz: null,
};
const istorija = []; // funkcije za "Назад"
let trenutni = null;

const $ekran = document.getElementById('ekran');
const $naslov = document.getElementById('naslov');
const $nazad = document.getElementById('nazad');
const $desno = document.getElementById('traka-desno');

// ---------- boje ----------

const TEME_PREDMETA = {
  'srpski-jezik': ['📖', '#ef476f'],
  'matematika': ['🔢', '#118ab2'],
  'svet-oko-nas': ['🌳', '#2bb673'],
  'priroda-i-drustvo': ['🌳', '#2bb673'],
  'engleski-jezik': ['💬', '#8e5cf7'],
  'istorija': ['🏺', '#e07a2f'],
  'geografija': ['🌍', '#14a3a3'],
  'biologija': ['🌿', '#3aa655'],
  'tehnika-i-tehnologija': ['⚙️', '#5c6b80'],
  'informatika-i-racunarstvo': ['💻', '#4f5bd5'],
};
const PALETA = ['#ef476f', '#118ab2', '#2bb673', '#8e5cf7', '#e07a2f', '#14a3a3', '#4f5bd5', '#d6409f'];

function hexURgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function pomesaj(hex, sa, udeo) { // udeo = koliko boje "sa" (0..1)
  const a = hexURgb(hex), b = hexURgb(sa);
  return '#' + a.map((v, i) => Math.round(v * (1 - udeo) + b[i] * udeo).toString(16).padStart(2, '0')).join('');
}
function nijanse(hex) {
  return { osnovna: hex, tamna: pomesaj(hex, '#000000', 0.2), svetla: pomesaj(hex, '#ffffff', 0.86), vedra: pomesaj(hex, '#ffffff', 0.25) };
}
function temaPredmeta(pr, i) {
  const t = TEME_PREDMETA[pr.id] || [];
  return { emoji: pr.emoji || t[0] || '📘', boja: pr.boja || t[1] || PALETA[i % PALETA.length] };
}
function stilTeme(hex, prefiks) {
  const n = nijanse(hex);
  return `--${prefiks}:${n.osnovna};--${prefiks}-tamna:${n.tamna};--${prefiks}-svetla:${prefiks === 'p' ? n.vedra : n.svetla}`;
}
function postaviTemu(hex) {
  const n = nijanse(hex || '#6c5ce7');
  const s = document.documentElement.style;
  s.setProperty('--boja', n.osnovna);
  s.setProperty('--boja-tamna', n.tamna);
  s.setProperty('--boja-svetla', n.svetla);
  document.querySelector('meta[name=theme-color]').setAttribute('content', '#ffffff');
}

// ---------- pomoćne ----------

function el(tag, attrs, ...deca) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const d of deca.flat()) {
    if (d == null || d === false) continue;
    e.append(d instanceof Node ? d : document.createTextNode(String(d)));
  }
  return e;
}

function prikazi(naslov, ...sadrzaj) {
  $naslov.textContent = naslov;
  $nazad.hidden = istorija.length === 0;
  $desno.textContent = '';
  document.querySelectorAll('body > .panel').forEach((p) => p.remove());
  $ekran.replaceChildren(...sadrzaj.flat().filter((x) => x instanceof Node));
  window.scrollTo(0, 0);
}

function idi(ekranFn) {
  istorija.push(trenutni);
  trenutni = ekranFn;
  ekranFn();
}
$nazad.addEventListener('click', () => {
  if (stanje.kviz && trenutni === ekranKviz && stanje.kviz.i < stanje.kviz.pitanja.length) {
    if (!confirm('Да прекинеш пропитивање?')) return;
  }
  zaustaviGovor();
  trenutni = istorija.pop() || ekranProfili;
  trenutni();
});

function uDom(fn) { istorija.length = 0; trenutni = fn; fn(); }
function izaberi(niz) { return niz[Math.floor(Math.random() * niz.length)]; }

function padez(n, jedan, dva, pet) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return n + ' ' + jedan;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' ' + dva;
  return n + ' ' + pet;
}

// školska ocena za procenat; ispod 45% nema ocene (bez jedinice — ovo je vežba)
function ocenaZa(pct) { return pct >= 90 ? 5 : pct >= 75 ? 4 : pct >= 60 ? 3 : pct >= 45 ? 2 : null; }
const NAZIV_OCENE = { 5: 'Одличан', 4: 'Врло добар', 3: 'Добар', 2: 'Довољан' };

// ---------- čuvanje napretka (po profilu, u localStorage) ----------

function napredak(pid) {
  try {
    const n = JSON.parse(localStorage.getItem('skolica:' + (pid || stanje.profil.id)));
    if (n && n.lekcije && n.pogresna) {
      n.pitanja = n.pitanja || {}; // kljuc -> {v: koliko puta viđeno, d: dan poslednjeg viđenja}
      n.dnevno = n.dnevno || { dan: 0, niz: 0 };
      return n;
    }
  } catch (_) { /* oštećen zapis — počni ispočetka */ }
  return { lekcije: {}, pogresna: {}, pitanja: {}, dnevno: { dan: 0, niz: 0 } };
}

// statistika za izaberiPitanja (logika.js)
function statistikaPitanja(n) {
  const s = {};
  for (const [k, p] of Object.entries(n.pitanja)) s[k] = { videno: p.v, dan: p.d };
  for (const k of Object.keys(n.pogresna)) s[k] = Object.assign(s[k] || { videno: 1, dan: 0 }, { pogresno: true });
  return s;
}

// niz dana zaredom sa urađenim dnevnim ponavljanjem (0 ako je prekinut)
function nizDana(n) {
  return n.dnevno.dan >= danasnjiDan() - 1 ? n.dnevno.niz : 0;
}

function sacuvaj(n) {
  try { localStorage.setItem('skolica:' + stanje.profil.id, JSON.stringify(n)); } catch (_) { /* privatni režim */ }
}

function zapamtiOdgovor(pitanje, tacno, ispravka) {
  const n = napredak();
  if (tacno) delete n.pogresna[pitanje.kljuc];
  else n.pogresna[pitanje.kljuc] = true;
  if (!ispravka) { // "Знао сам…" ne broji isto pitanje dvaput
    const p = n.pitanja[pitanje.kljuc] || { v: 0 };
    n.pitanja[pitanje.kljuc] = { v: p.v + 1, d: danasnjiDan() };
  }
  sacuvaj(n);
}

// sva pitanja iz datih lekcija, sa ključem za napredak i podacima o lekciji
async function fondPitanja(parovi) { // [{pr, l}]
  const fond = [];
  for (const { pr, l } of parovi) {
    const podaci = await ucitajLekciju(l);
    for (const q of podaci.pitanja) {
      fond.push(Object.assign({}, q, {
        kljuc: pr.id + '/' + l.id + '/' + q.id,
        grupa: q.grupa ? pr.id + '/' + l.id + '/' + q.grupa : undefined,
        lekcijaId: l.id, lekcijaNaziv: l.naziv, predmetNaziv: pr.naziv,
      }));
    }
  }
  return fond;
}

// lekcije profila koje je dete već radilo (za dnevno ponavljanje)
function radjeneLekcije(n) {
  const kljucevi = Object.keys(n.pitanja).concat(Object.keys(n.pogresna));
  const parovi = [];
  for (const pr of stanje.profil.predmeti) {
    for (const l of pr.lekcije) {
      const pref = pr.id + '/' + l.id;
      if (n.lekcije[pref] || kljucevi.some((k) => k.startsWith(pref + '/'))) parovi.push({ pr, l });
    }
  }
  return parovi;
}

function odgovorNaKartici(q) {
  if (q.tip === 'abc') return q.ponudjeno[q.tacno];
  if (q.tip === 'tn') return q.tacno ? '👍 Тачно' : '👎 Нетачно';
  if (q.tip === 'vise') return q.tacni.map((i) => q.ponudjeno[i]).join(', ');
  if (q.tip === 'redosled') return q.stavke.map((s, i) => `${i + 1}. ${s}`).join('\n');
  if (q.tip === 'praznine') return parsirajPraznine(q.tekst).map((d) => d.tekst || d.odgovor).join('');
  if (q.tip === 'greska') return parsirajGresku(q.tekst).map((r) => (r.greska ? r.ispravno : r.razmak ? ' ' : r.rec || r.znak)).join('');
  return q.prihvaceno[0];
}

// lice kartice: za tipove kojima pitanje nije dovoljno, dodaj rečenicu/stavke
function dodatakKartice(q) {
  if (q.tip === 'praznine') return parsirajPraznine(q.tekst).map((d) => d.tekst || '_____').join('');
  if (q.tip === 'greska') return parsirajGresku(q.tekst).map((r) => (r.razmak ? ' ' : r.rec || r.znak)).join('');
  if (q.tip === 'redosled') return promesajDrugacije(q.stavke).join(', ');
  if (q.tip === 'vise') return q.ponudjeno.join(', ');
  return null;
}

function savladano(n, pr) {
  return pr.lekcije.filter((l) => (n.lekcije[pr.id + '/' + l.id] || {}).najbolje >= 90).length;
}

// ---------- čitanje naglas ----------

const imaGovor = 'speechSynthesis' in window;
function srpskiGlas() {
  if (!imaGovor) return null;
  return speechSynthesis.getVoices().find((v) => /^sr([-_]|$)/i.test(v.lang)) || null;
}
if (imaGovor) {
  speechSynthesis.addEventListener('voiceschanged', () => {
    const ok = !!srpskiGlas();
    document.querySelectorAll('.dugme-zvuk').forEach((b) => { b.hidden = !ok; });
  });
}
function procitaj(tekst) {
  const glas = srpskiGlas();
  if (!glas) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(tekst);
  u.voice = glas;
  u.lang = glas.lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}
function zaustaviGovor() { if (imaGovor) speechSynthesis.cancel(); }

// ---------- učitavanje podataka ----------

async function ucitajJSON(putanja) {
  const r = await fetch(putanja, { cache: 'no-cache' });
  if (!r.ok) throw new Error(putanja + ': ' + r.status);
  return r.json();
}

const kesLekcija = new Map();
async function ucitajLekciju(lekcija) {
  if (!kesLekcija.has(lekcija.fajl)) kesLekcija.set(lekcija.fajl, await ucitajJSON(lekcija.fajl));
  return kesLekcija.get(lekcija.fajl);
}

// ---------- ekrani ----------

function ekranProfili() {
  stanje.profil = null;
  document.body.classList.remove('mali');
  postaviTemu('#222222');
  prikazi('',
    el('div', { class: 'logo' },
      el('img', { src: 'ikonice/ikonica-512.png', alt: '' }),
      el('h2', {}, 'Школица')),
    el('h2', { class: 'uvod' }, 'Ко учи данас?'),
    el('div', { class: 'profili' },
      stanje.index.profili.map((p) => {
        const n = napredak(p.id);
        const ukupno = p.predmeti.reduce((s, pr) => s + savladano(n, pr), 0);
        const ocenjeno = Object.values(n.lekcije).filter((r) => ocenaZa(r.najbolje)).length;
        return el('button', {
          class: 'plocica profil', style: stilTeme(p.boja || '#6c5ce7', 't'),
          onclick: () => { stanje.profil = p; idi(ekranPredmeti); },
        },
        el('span', { class: 'slika' }, el('span', { class: 'emoji' }, p.emoji || '🙂')),
        el('span', { class: 'opis' },
          el('span', { class: 'ime' }, p.ime),
          el('span', { class: 'meta' }, p.razred + '. разред'),
          el('span', { class: 'meta' }, ukupno ? '⭐ ' + padez(ukupno, 'лекција', 'лекције', 'лекција') + ' за петицу'
            : ocenjeno ? padez(ocenjeno, 'лекција урађена', 'лекције урађене', 'лекција урађено') : 'Још нема оцена')));
      })),
  );
}

function primeniProfil() {
  const p = stanje.profil;
  document.body.classList.toggle('mali', p.razred <= 2);
  postaviTemu(p.boja);
}

function ekranPredmeti() {
  primeniProfil();
  const p = stanje.profil;
  const n = napredak();
  const sat = new Date().getHours();
  const pozdrav = sat < 12 ? 'Добро јутро' : sat < 18 ? 'Здраво' : 'Добро вече';
  if (!p.predmeti.length) {
    prikazi(p.ime, el('p', { class: 'prazno' }, el('span', { class: 'veliki' }, '📚'), 'Још нема унетих лекција.'));
    return;
  }
  // dnevno ponavljanje: nekoliko pitanja iz već rađenih lekcija, svih predmeta
  const radjene = radjeneLekcije(n);
  const urađenoDanas = n.dnevno.dan === danasnjiDan();
  const niz = nizDana(n);
  const brojDnevno = p.razred <= 2 ? 5 : 8;
  const dnevno = el('button', {
    class: 'dnevno' + (urađenoDanas ? ' gotovo' : ''), disabled: radjene.length === 0,
    onclick: () => pokreniDnevno(brojDnevno),
  },
  el('span', { class: 'ikona' }, urađenoDanas ? '✅' : '🧠'),
  el('span', { class: 'tekst' },
    el('b', {}, urađenoDanas ? 'Понављање за данас је готово!' : 'Дневно понављање'),
    el('span', {}, radjene.length === 0
      ? 'Откључава се кад урадиш прву лекцију.'
      : urađenoDanas ? 'Можеш још једном ако желиш.' : `${brojDnevno} питања из старих лекција, да се не заборави.`)),
  niz > 0 && el('span', { class: 'niz-dana', title: 'дана заредом' }, '🔥 ' + niz));

  prikazi(p.ime,
    el('div', { class: 'pozdrav' },
      el('h2', {}, `${pozdrav}, ${p.ime}! 👋`),
      el('p', {}, 'Шта учимо данас?')),
    dnevno,
    el('h3', { class: 'odeljak' }, 'Предмети'),
    el('div', { class: 'predmeti' },
      p.predmeti.map((pr, i) => {
        const t = temaPredmeta(pr, i);
        const gotovo = savladano(n, pr);
        const ukupno = pr.lekcije.length;
        return el('button', {
          class: 'plocica predmet', style: stilTeme(t.boja, 't'),
          onclick: () => { stanje.predmet = pr; stanje.izabrane = new Set(); idi(ekranLekcije); },
        },
        el('span', { class: 'slika' },
          gotovo > 0 && el('span', { class: 'znacka' }, `⭐ ${gotovo}/${ukupno}`),
          el('span', { class: 'emoji' }, t.emoji)),
        el('span', { class: 'opis' },
          el('span', { class: 'ime' }, pr.naziv),
          el('span', { class: 'meta' }, padez(ukupno, 'лекција', 'лекције', 'лекција')),
          el('span', { class: 'traka', style: 'display:block' }, el('div', { style: `width:${ukupno ? (gotovo / ukupno) * 100 : 0}%` }))));
      })),
  );
}

function ekranLekcije() {
  primeniProfil();
  const pr = stanje.predmet;
  const t = temaPredmeta(pr, stanje.profil.predmeti.indexOf(pr));
  const n = napredak();
  const izab = stanje.izabrane;

  const start = el('button', { class: 'dugme', onclick: () => pokreni() });
  const kartice = el('button', { class: 'dugme sporedno', onclick: () => pokreniKartice() }, '🃏 Учи');
  const redovi = [];
  const sveCip = el('button', {
    class: 'cip',
    onclick: () => {
      const sve = izab.size !== pr.lekcije.length;
      izab.clear();
      if (sve) pr.lekcije.forEach((l) => izab.add(l.id));
      osvezi();
    },
  });

  const osvezi = () => {
    redovi.forEach(({ red, l, cb }) => {
      const da = izab.has(l.id);
      cb.checked = da;
      red.classList.toggle('izabrana', da);
      red.querySelector('.kvacica').textContent = da ? '✓' : '';
    });
    start.disabled = izab.size === 0;
    kartice.disabled = izab.size === 0;
    start.textContent = izab.size === 0 ? 'Изабери лекцију' : `Крени! 🚀`;
    const sve = izab.size === pr.lekcije.length;
    sveCip.textContent = sve ? '✕ Поништи избор' : '☑️ Изабери све';
    sveCip.classList.toggle('aktivan', sve);
  };

  pr.lekcije.forEach((l) => {
    const rez = n.lekcije[pr.id + '/' + l.id];
    let oznaka;
    if (rez) {
      const o = ocenaZa(rez.najbolje);
      oznaka = o
        ? el('span', { class: 'ocena-mala o' + o, title: 'најбоље: ' + rez.najbolje + '%', 'aria-label': 'оцена ' + o }, String(o))
        : el('span', { class: 'vezbaj' }, 'још вежбе');
    } else {
      oznaka = el('span', { class: 'novo' }, 'ново');
    }
    const cb = el('input', {
      type: 'checkbox',
      onchange: (e) => { e.target.checked ? izab.add(l.id) : izab.delete(l.id); osvezi(); },
    });
    const red = el('label', { class: 'lekcija' }, cb, el('span', { class: 'kvacica' }), el('span', { class: 'naziv' }, l.naziv), oznaka);
    redovi.push({ red, l, cb });
  });

  const segment = el('div', { class: 'segment' },
    [[10, '10 питања'], [20, '20 питања'], [0, 'Сва']].map(([v, txt]) => el('button', {
      class: stanje.broj === v ? 'izabrano' : '',
      onclick: (e) => {
        stanje.broj = v;
        segment.querySelectorAll('button').forEach((b) => b.classList.remove('izabrano'));
        e.currentTarget.classList.add('izabrano');
      },
    }, txt)));

  const prefiks = pr.id + '/';
  const brojPogresnih = Object.keys(n.pogresna).filter((k) => k.startsWith(prefiks)).length;

  prikazi(pr.naziv,
    el('div', { class: 'zaglavlje-predmeta', style: stilTeme(t.boja, 't') },
      el('span', { class: 'ikona' }, t.emoji),
      el('div', {}, el('h2', {}, pr.naziv), el('p', {}, 'Изабери лекције за пропитивање'))),
    el('div', { class: 'cipovi' },
      pr.lekcije.length > 1 && sveCip,
      brojPogresnih > 0 && el('button', { class: 'cip greske', onclick: () => pokreni({ samoPogresna: true }) },
        `🔁 Понови грешке (${brojPogresnih})`)),
    el('div', { class: 'lekcije', style: stilTeme(t.boja, 't') }, redovi.map((r) => r.red)),
    el('div', { class: 'akcije' }, el('div', { class: 'oznaka' }, 'Колико питања?'), segment,
      el('div', { class: 'dva-dugmeta' }, kartice, start)),
  );
  osvezi();
}

function greskaUcitavanja(e) {
  prikazi('Грешка', el('p', { class: 'greska' }, 'Не могу да учитам питања. Провери интернет и покушај поново.'));
  console.error(e);
}

async function pokreni({ samoPogresna = false, pitanja = null } = {}) {
  const pr = stanje.predmet;
  let skup;
  try {
    if (pitanja) {
      skup = promesaj(pitanja);
    } else {
      const n = napredak();
      const lekcije = samoPogresna
        ? pr.lekcije.filter((l) => Object.keys(n.pogresna).some((k) => k.startsWith(pr.id + '/' + l.id + '/')))
        : pr.lekcije.filter((l) => stanje.izabrane.has(l.id));
      const fond = await fondPitanja(lekcije.map((l) => ({ pr, l })));
      skup = samoPogresna
        ? promesaj(fond.filter((q) => n.pogresna[q.kljuc]))
        : izaberiPitanja(fond, stanje.broj, statistikaPitanja(n), danasnjiDan());
    }
  } catch (e) { greskaUcitavanja(e); return; }
  const izDnevnog = !!(pitanja && stanje.kviz && stanje.kviz.izDnevnog);
  zapocniKviz(skup, {
    naslov: izDnevnog ? stanje.kviz.naslov : pr.naziv,
    ponavljanje: samoPogresna || !!pitanja, // ponavljanje grešaka ne menja "najbolji rezultat" lekcije
    izDnevnog,
  });
}

async function pokreniDnevno(broj) {
  const n = napredak();
  let skup;
  try {
    const fond = await fondPitanja(radjeneLekcije(n));
    skup = izaberiPitanja(fond, broj, statistikaPitanja(n), danasnjiDan());
  } catch (e) { greskaUcitavanja(e); return; }
  zapocniKviz(skup, { naslov: 'Дневно понављање', ponavljanje: true, dnevno: true, izDnevnog: true });
}

function zapocniKviz(skup, opcije) {
  if (!skup.length) {
    prikazi(opcije.naslov, el('p', { class: 'prazno' }, el('span', { class: 'veliki' }, '🤷'), 'Нема питања за изабране лекције.'));
    return;
  }
  for (const q of skup) {
    if (q.tip === 'abc' || q.tip === 'vise') q.redosled = promesaj(q.ponudjeno.map((_, i) => i));
    if (q.tip === 'redosled') q.izmesano = promesajDrugacije(q.stavke);
    if (q.tip === 'praznine') {
      q.izmesano = promesaj(parsirajPraznine(q.tekst).filter((d) => d.odgovor).map((d) => d.odgovor).concat(q.visak || []));
    }
  }
  stanje.kviz = Object.assign({ pitanja: skup, i: 0, odgovori: [], niz: 0, ponavljanje: false, dnevno: false, izDnevnog: false }, opcije);
  if (trenutni === ekranKviz || trenutni === ekranRezultat || trenutni === ekranKartice) { trenutni = ekranKviz; ekranKviz(); }
  else idi(ekranKviz);
}

// ---------- kartice za učenje ----------

async function pokreniKartice() {
  const pr = stanje.predmet;
  let fond;
  try {
    fond = await fondPitanja(pr.lekcije.filter((l) => stanje.izabrane.has(l.id)).map((l) => ({ pr, l })));
  } catch (e) { greskaUcitavanja(e); return; }
  // pitanja o istom podatku (ista grupa) — dovoljna je jedna kartica
  const grupe = new Set();
  const spil = fond.filter((q) => !q.grupa || (!grupe.has(q.grupa) && grupe.add(q.grupa)));
  stanje.kartice = { sve: spil, spil: spil.slice(), znam: 0, okrenuta: false };
  idi(ekranKartice);
}

function ekranKartice() {
  const s = stanje.kartice;
  const pr = stanje.predmet;
  if (!s.spil.length) {
    prikazi(pr.naziv,
      el('div', { class: 'rezultat' },
        el('div', { class: 'veliki-emoji' }, '🎉'),
        el('h2', {}, 'Прошли смо све картице!'),
        el('p', { class: 'poruka' }, 'Сад провери колико знаш.'),
        el('button', { class: 'dugme', onclick: () => pokreni() }, 'Пропитај ме 🚀'),
        el('button', {
          class: 'dugme sporedno',
          onclick: () => { s.spil = promesaj(s.sve); s.znam = 0; s.okrenuta = false; ekranKartice(); },
        }, '🔁 Још једном')));
    return;
  }
  const q = s.spil[0];
  const ukupno = s.sve.length;
  const tipNaziv = ['tn', 'vise', 'redosled', 'praznine', 'greska'].includes(q.tip) ? TIP_NAZIV[q.tip] : 'Питање';

  const savet = el('p', { class: 'savet' }, '👆 Размисли, па додирни картицу');
  const dugmad = el('div', { class: 'dva-dugmeta' },
    el('button', {
      class: 'dugme sporedno',
      onclick: () => { s.spil.push(s.spil.shift()); s.okrenuta = false; ekranKartice(); },
    }, '🔁 Још учим'),
    el('button', {
      class: 'dugme zeleno',
      onclick: () => { s.spil.shift(); s.znam++; s.okrenuta = false; ekranKartice(); },
    }, '✓ Знам'));
  const okreni = () => {
    s.okrenuta = !s.okrenuta;
    kartica.classList.toggle('okrenuta', s.okrenuta);
    dugmad.hidden = !s.okrenuta;
    savet.hidden = s.okrenuta;
  };
  const t = temaPredmeta(pr, stanje.profil.predmeti.indexOf(pr));
  const kartica = el('div', {
    class: 'kartica', role: 'button', style: stilTeme(t.boja, 't'), tabindex: '0', onclick: okreni,
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); okreni(); } },
  },
  el('div', { class: 'kartica-unutra' },
    el('div', { class: 'lice' },
      el('span', { class: 'tip-pitanja' }, tipNaziv),
      el('p', { class: 'kartica-tekst' }, q.pitanje, dodatakKartice(q) && el('span', { class: 'kartica-dodatak' }, dodatakKartice(q))),
      el('span', { class: 'lekcija-ime' }, '📄 ' + q.lekcijaNaziv)),
    el('div', { class: 'nalicje' },
      el('span', { class: 'tip-pitanja' }, 'Одговор'),
      el('p', { class: 'kartica-odgovor' + (odgovorNaKartici(q).length > 40 ? ' dugacak' : '') }, odgovorNaKartici(q)),
      q.objasnjenje && el('p', { class: 'kartica-objasnjenje' }, q.objasnjenje))));
  dugmad.hidden = true;

  const mali = stanje.profil.razred <= 2;
  const zvuk = mali && imaGovor && el('button', {
    class: 'dugme-zvuk', 'aria-label': 'Прочитај', hidden: !srpskiGlas(),
    onclick: () => procitaj(s.okrenuta
      ? (q.tip === 'tn' ? (q.tacno ? 'Тачно' : 'Нетачно') : odgovorNaKartici(q)) + '. ' + (q.objasnjenje || '')
      : q.pitanje),
  }, '🔊');

  prikazi(pr.naziv,
    kartica,
    el('div', { class: 'ispod-kartice' }, savet, zvuk || ''),
    dugmad);
  $desno.textContent = `${s.znam}/${ukupno}`;
}

const TIP_NAZIV = {
  abc: 'Заокружи тачан одговор', tn: 'Тачно или нетачно?', upis: 'Упиши одговор',
  vise: 'Изабери све тачне одговоре', redosled: 'Поређај правилним редом',
  praznine: 'Допуни празнине', greska: 'Пронађи грешку',
};

function ekranKviz() {
  const k = stanje.kviz;
  if (k.i >= k.pitanja.length) { trenutni = ekranRezultat; ekranRezultat(); return; }
  const q = k.pitanja[k.i];
  const mali = stanje.profil.razred <= 2;
  let odgovoreno = false;

  const kutija = el('div', { class: 'pitanje-kutija' });
  const mestoPanela = el('div');
  const nizEl = el('span', { class: 'niz' }, k.niz >= 2 ? `🔥 ${k.niz}` : '');

  const zabelezi = (tacno, ispravka) => {
    k.odgovori[k.i] = { q, tacno };
    zapamtiOdgovor(q, tacno, ispravka);
  };

  const dalje = () => { zaustaviGovor(); k.i++; ekranKviz(); };

  const prikaziPanel = (tacno, detalji, dodatnaDugmad) => {
    odgovoreno = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    kutija.classList.remove('pogodak', 'promasaj');
    void kutija.offsetWidth; // ponovo pokreni animaciju
    kutija.classList.add(tacno ? 'pogodak' : 'promasaj');
    const poslednje = k.i + 1 >= k.pitanja.length;
    const pohvale = ['Браво!', 'Тачно!', 'Супер!', 'Одлично!', 'Тако је!', 'Фантастично!'];
    const uteha = ['Није тачно', 'Ово није добро', 'Ништа зато, учимо!'];
    // panel ide direktno u <body>: animacija ekrana (transform) bi pokvarila position: fixed
    document.querySelectorAll('body > .panel').forEach((p) => p.remove());
    mestoPanela.replaceChildren(el('div', { class: 'razmak-za-panel' }));
    document.body.append(
      el('div', { class: 'panel ' + (tacno ? 'tacno' : 'netacno') },
        el('div', { class: 'unutra' },
          el('div', { class: 'naslov-panela' }, el('span', { class: 'krug' }, tacno ? '✓' : '✕'), izaberi(tacno ? pohvale : uteha)),
          el('div', { class: 'detalji' }, detalji, q.objasnjenje && el('div', {}, q.objasnjenje)),
          el('button', { class: 'dugme', onclick: dalje }, poslednje ? 'Види резултат 🏁' : 'Даље'),
          dodatnaDugmad)));
    nizEl.textContent = k.niz >= 2 ? `🔥 ${k.niz}` : '';
    const kockica = document.querySelectorAll('.kockice span')[k.i];
    if (kockica) { kockica.className = tacno ? 't' : 'n'; kockica.textContent = tacno ? '✓' : '✕'; }
  };

  const tacnoOdgovoreno = (tacno) => { k.niz = tacno ? k.niz + 1 : 0; };

  let odgovorEl;
  let tekstZaCitanje = q.pitanje;

  if (q.tip === 'abc' || q.tip === 'tn') {
    const opcije = q.tip === 'abc'
      ? q.redosled.map((orig, poz) => ({ tekst: q.ponudjeno[orig], tacna: orig === q.tacno, slovo: 'абвгде'[poz] }))
      : [{ tekst: 'Тачно', emoji: '👍', tacna: q.tacno === true }, { tekst: 'Нетачно', emoji: '👎', tacna: q.tacno === false }];
    if (q.tip === 'abc') tekstZaCitanje += '. ' + opcije.map((o) => o.slovo + ': ' + o.tekst).join('. ');
    const dugmad = opcije.map((o) => el('button', {
      class: 'odgovor',
      onclick: (e) => {
        if (odgovoreno) return;
        const kliknuto = e.currentTarget;
        dugmad.forEach((b, idx) => {
          b.disabled = true;
          if (opcije[idx].tacna) b.classList.add('tacan');
          else if (b !== kliknuto) b.classList.add('ugaseno');
        });
        if (!o.tacna) kliknuto.classList.add('pogresan');
        zabelezi(o.tacna);
        tacnoOdgovoreno(o.tacna);
        const tacnaOpcija = opcije.find((x) => x.tacna);
        prikaziPanel(o.tacna, !o.tacna && el('div', {}, 'Тачан одговор: ', el('b', {}, tacnaOpcija.tekst)));
      },
    },
    o.slovo && el('span', { class: 'slovo' }, o.slovo),
    o.emoji && el('span', { class: 'emoji' }, o.emoji),
    el('span', {}, o.tekst)));
    odgovorEl = el('div', { class: 'odgovori' + (q.tip === 'tn' ? ' dva' : '') }, dugmad);
  } else if (q.tip === 'vise') {
    // više tačnih: dete označi sve za koje misli da su tačni, pa "Провери"
    const izabrano = new Set();
    const proveri = el('button', { class: 'dugme', disabled: true }, 'Провери');
    const redosledV = q.redosled || q.ponudjeno.map((_, i) => i);
    tekstZaCitanje += '. ' + redosledV.map((i) => q.ponudjeno[i]).join('. ');
    const dugmad = redosledV.map((orig) => el('button', {
      class: 'odgovor visestruki',
      onclick: (e) => {
        if (odgovoreno) return;
        izabrano.has(orig) ? izabrano.delete(orig) : izabrano.add(orig);
        e.currentTarget.classList.toggle('oznaceno', izabrano.has(orig));
        proveri.disabled = izabrano.size === 0;
      },
    }, el('span', { class: 'polje-kvacice' }), el('span', {}, q.ponudjeno[orig])));
    proveri.addEventListener('click', () => {
      if (odgovoreno) return;
      const t = istiSkup([...izabrano], q.tacni);
      dugmad.forEach((b, poz) => {
        const orig = redosledV[poz];
        b.disabled = true;
        b.classList.remove('oznaceno');
        const tacan = q.tacni.includes(orig);
        const oznacen = izabrano.has(orig);
        b.classList.add(tacan && oznacen ? 'tacan' : tacan ? 'propusteno' : oznacen ? 'pogresan' : 'ugaseno');
      });
      proveri.hidden = true;
      zabelezi(t);
      tacnoOdgovoreno(t);
      prikaziPanel(t, !t && el('div', {}, 'Тачни одговори: ', el('b', {}, q.tacni.map((i) => q.ponudjeno[i]).join(', '))));
    });
    odgovorEl = el('div', {}, el('div', { class: 'odgovori' }, dugmad), el('div', { class: 'razmak-dugme' }, proveri));
  } else if (q.tip === 'redosled') {
    // slaganje redosleda dodirom: stavka iz banke ide na kraj spiska, dodir u spisku je vraća
    const banka = q.izmesano || promesajDrugacije(q.stavke);
    const slozeno = [];
    const lista = el('ol', { class: 'redosled-lista' });
    const bankaEl = el('div', { class: 'banka' });
    const proveri = el('button', { class: 'dugme', disabled: true }, 'Провери');
    tekstZaCitanje += '. ' + banka.join('. ');
    const crtaj = () => {
      lista.replaceChildren(...q.stavke.map((_, i) => {
        const s = slozeno[i];
        return el('li', { class: s ? 'puno' : 'slobodno' },
          el('span', { class: 'broj' }, i + 1),
          s ? el('button', {
            class: 'stavka', disabled: odgovoreno,
            onclick: () => { if (odgovoreno) return; slozeno.splice(i, 1); crtaj(); },
          }, s) : el('span', { class: 'mesto' }, i === slozeno.length ? 'Додирни ставку испод' : ''));
      }));
      bankaEl.replaceChildren(...banka.filter((s) => !slozeno.includes(s)).map((s) => el('button', {
        class: 'stavka', onclick: () => { if (odgovoreno) return; slozeno.push(s); crtaj(); },
      }, s)));
      bankaEl.hidden = slozeno.length === q.stavke.length;
      proveri.disabled = slozeno.length !== q.stavke.length;
    };
    proveri.addEventListener('click', () => {
      if (odgovoreno) return;
      const t = istiNiz(slozeno, q.stavke);
      odgovoreno = true;
      crtaj();
      lista.querySelectorAll('li').forEach((li, i) => li.classList.add(slozeno[i] === q.stavke[i] ? 'tacan' : 'pogresan'));
      proveri.hidden = true;
      zabelezi(t);
      tacnoOdgovoreno(t);
      prikaziPanel(t, !t && el('div', {}, 'Тачан редослед:', el('ol', { class: 'tacan-redosled' }, q.stavke.map((s) => el('li', {}, s)))));
    });
    crtaj();
    odgovorEl = el('div', {}, lista, bankaEl, el('div', { class: 'razmak-dugme' }, proveri));
  } else if (q.tip === 'praznine') {
    // dopuni praznine rečima iz ponude: dodir na reč popunjava prvu praznu, dodir na prazninu je prazni
    const delovi = parsirajPraznine(q.tekst);
    const odgovori = delovi.filter((d) => d.odgovor).map((d) => d.odgovor);
    const reci = q.izmesano || promesaj(odgovori.concat(q.visak || []));
    const popuna = odgovori.map(() => null); // indeks reči iz ponude
    const recenica = el('p', { class: 'recenica' });
    const bankaEl = el('div', { class: 'banka' });
    const proveri = el('button', { class: 'dugme', disabled: true }, 'Провери');
    tekstZaCitanje += '. ' + delovi.map((d) => d.tekst || ' ... ').join('');
    const crtaj = () => {
      let b = 0;
      recenica.replaceChildren(...delovi.map((d) => {
        if (d.tekst) return document.createTextNode(d.tekst);
        const i = b++;
        const r = popuna[i];
        return el('button', {
          class: 'praznina' + (r == null ? '' : ' puna'), disabled: odgovoreno,
          onclick: () => { if (odgovoreno) return; popuna[i] = null; crtaj(); },
        }, r == null ? ' ' : reci[r]);
      }));
      bankaEl.replaceChildren(...reci.map((r, idx) => el('button', {
        class: 'stavka rec-ponuda', disabled: popuna.includes(idx) || odgovoreno,
        onclick: () => {
          const prvo = popuna.indexOf(null);
          if (odgovoreno || prvo < 0) return;
          popuna[prvo] = idx;
          crtaj();
        },
      }, r)));
      proveri.disabled = popuna.includes(null);
    };
    proveri.addEventListener('click', () => {
      if (odgovoreno) return;
      const tacne = popuna.map((r, i) => normalizuj(reci[r]) === normalizuj(odgovori[i]));
      const t = tacne.every(Boolean);
      odgovoreno = true;
      crtaj();
      recenica.querySelectorAll('.praznina').forEach((p, i) => p.classList.add(tacne[i] ? 'tacan' : 'pogresan'));
      bankaEl.hidden = true;
      proveri.hidden = true;
      zabelezi(t);
      tacnoOdgovoreno(t);
      prikaziPanel(t, !t && el('div', {}, 'Тачно је: ',
        delovi.map((d) => (d.tekst ? d.tekst : el('b', {}, d.odgovor)))));
    });
    crtaj();
    odgovorEl = el('div', {}, recenica, bankaEl, el('div', { class: 'razmak-dugme' }, proveri));
  } else if (q.tip === 'greska') {
    // pronađi grešku: dodir na reč; tačno ako je dodirnuta pogrešna reč
    const reci = parsirajGresku(q.tekst);
    tekstZaCitanje += '. ' + reci.map((r) => r.rec || r.znak || ' ').join('');
    const greska = reci.find((r) => r.greska);
    const dugmad = [];
    const recenica = el('p', { class: 'recenica greska-recenica' }, reci.map((r) => {
      if (r.razmak) return document.createTextNode(' ');
      if (r.znak) return document.createTextNode(r.znak);
      const b = el('button', {
        class: 'rec',
        onclick: () => {
          if (odgovoreno) return;
          const t = !!r.greska;
          dugmad.forEach((x) => { x.disabled = true; });
          b.classList.add(t ? 'pogodjena' : 'promasena');
          greskaEl.classList.add('otkrivena');
          greskaEl.after(el('span', { class: 'ispravka' }, ' ' + greska.ispravno));
          zabelezi(t);
          tacnoOdgovoreno(t);
          prikaziPanel(t, el('div', {}, 'Тачно је: ',
            reci.map((x) => (x.greska ? el('b', {}, x.ispravno) : x.razmak ? ' ' : x.rec || x.znak))));
        },
      }, r.rec);
      dugmad.push(b);
      if (r.greska) b.dataset.greska = '1';
      return b;
    }));
    const greskaEl = dugmad.find((b) => b.dataset.greska);
    odgovorEl = recenica;
  } else if (q.tip === 'upis') {
    const unos = el('input', {
      class: 'upis', type: 'text', placeholder: 'Овде упиши одговор…',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
      enterkeyhint: 'done', lang: 'sr',
    });
    const proveri = el('button', { class: 'dugme' }, 'Провери');
    const uradi = () => {
      if (odgovoreno) return;
      if (!unos.value.trim()) { unos.focus(); return; }
      const r = proveriUpis(unos.value, q.prihvaceno);
      unos.disabled = true;
      proveri.hidden = true;
      unos.classList.add(r.tacno ? 'tacan' : 'pogresan');
      zabelezi(r.tacno);
      tacnoOdgovoreno(r.tacno);
      if (r.tacno) {
        prikaziPanel(true, !r.tacnoIspisano && el('div', { class: 'napomena' }, '✏️ Пази како се пише: ', el('b', {}, r.ocekivano)));
      } else {
        const priznaj = el('button', {
          class: 'dugme priznaj',
          onclick: () => {
            unos.classList.replace('pogresan', 'tacan');
            zabelezi(true, true);
            k.niz += 1;
            prikaziPanel(true, el('div', {}, 'Тачан одговор: ', el('b', {}, r.ocekivano)));
          },
        }, 'Знао сам, куцао сам другачије');
        prikaziPanel(false, el('div', {}, 'Тачан одговор: ', el('b', {}, r.ocekivano)), priznaj);
      }
    };
    proveri.addEventListener('click', uradi);
    unos.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); uradi(); } });
    odgovorEl = el('div', {}, unos, proveri);
  } else {
    odgovorEl = el('div', {},
      el('p', { class: 'greska' }, 'Непознат тип питања: ' + q.tip),
      el('button', { class: 'dugme', onclick: dalje }, 'Даље'));
  }

  const zvuk = mali && imaGovor && el('button', {
    class: 'dugme-zvuk', 'aria-label': 'Прочитај питање', hidden: !srpskiGlas(),
    onclick: () => procitaj(tekstZaCitanje),
  }, '🔊');

  kutija.append(
    el('span', { class: 'tip-pitanja' }, TIP_NAZIV[q.tip] || 'Питање'),
    el('div', { class: 'pitanje-red' }, el('p', { class: 'pitanje-tekst' }, q.pitanje), zvuk || ''),
    odgovorEl,
    el('div', { class: 'lekcija-ime' }, k.izDnevnog && el('span', {}, q.predmetNaziv), el('span', {}, '📄 ' + q.lekcijaNaziv)));

  prikazi(k.naslov,
    el('div', { class: 'kviz-vrh' },
      el('div', { class: 'kockice', 'aria-hidden': 'true' },
        k.pitanja.map((_, i) => {
          const o = k.odgovori[i];
          return el('span', { class: o ? (o.tacno ? 't' : 'n') : i === k.i ? 'sad' : '' }, o ? (o.tacno ? '✓' : '✕') : '');
        })),
      nizEl),
    kutija,
    mestoPanela);
  $desno.textContent = `${k.i + 1}/${k.pitanja.length}`;
}

function konfete() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const boje = ['#ff5a5f', '#ffc83d', '#2bb673', '#118ab2', '#8e5cf7', '#ff8a3d'];
  for (let i = 0; i < 80; i++) {
    const c = el('div', {
      class: 'konfeta',
      style: `left:${Math.random() * 100}vw;background:${izaberi(boje)};animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * 0.6}s;transform:rotate(${Math.random() * 360}deg)`,
    });
    document.body.append(c);
    setTimeout(() => c.remove(), 5000);
  }
}

function ekranRezultat() {
  const k = stanje.kviz;
  const ukupno = k.pitanja.length;
  const tacnih = k.odgovori.filter((o) => o && o.tacno).length;
  const procenat = Math.round((tacnih / ukupno) * 100);
  const pogresna = k.odgovori.filter((o) => o && !o.tacno).map((o) => o.q);

  // najbolji rezultat po lekciji — samo ako je iz te lekcije bilo dovoljno pitanja
  const n = napredak();
  const poLekciji = {};
  for (const o of k.odgovori) {
    if (!o) continue;
    const p = poLekciji[o.q.lekcijaId] || (poLekciji[o.q.lekcijaId] = { t: 0, u: 0 });
    p.u++; if (o.tacno) p.t++;
  }
  for (const [lid, p] of Object.entries(k.ponavljanje ? {} : poLekciji)) {
    const l = stanje.predmet.lekcije.find((x) => x.id === lid);
    const potrebno = Math.min(5, (l && l.brojPitanja) || 5);
    if (p.u < potrebno) continue;
    const kljuc = stanje.predmet.id + '/' + lid;
    const pct = Math.round((p.t / p.u) * 100);
    const stari = n.lekcije[kljuc];
    n.lekcije[kljuc] = { najbolje: Math.max(pct, stari ? stari.najbolje : 0), puta: (stari ? stari.puta : 0) + 1 };
  }
  // dnevno ponavljanje: jednom dnevno produži niz dana zaredom
  const danas = danasnjiDan();
  if (k.dnevno && n.dnevno.dan !== danas) {
    n.dnevno = { dan: danas, niz: n.dnevno.dan === danas - 1 ? n.dnevno.niz + 1 : 1 };
  }
  sacuvaj(n);
  const niz = k.dnevno ? nizDana(n) : 0;

  const ocena = ocenaZa(procenat);
  const poruka = procenat === 100 ? 'Све тачно! 🎉'
    : ocena === 5 ? 'Скоро све тачно!'
      : ocena >= 3 ? 'Понови погрешна, па ће бити и петица.'
        : ocena === 2 ? 'Прочитај још једном оно што није ишло.'
          : 'Прочитај лекцију још једном, па пробај опет.';

  prikazi('Резултат',
    el('div', { class: 'rezultat' },
      el('div', { class: 'ocena-znak ' + (ocena ? 'o' + ocena : 'bez'), role: 'img', 'aria-label': ocena ? 'оцена ' + ocena : 'без оцене' }, ocena ? String(ocena) : '📚'),
      el('p', { class: 'ocena-naziv' }, ocena ? NAZIV_OCENE[ocena] : 'Покушај поново'),
      el('p', { class: 'od' }, `${tacnih} од ${ukupno} тачно`),
      el('p', { class: 'poruka' }, poruka),
      niz > 0 && el('p', { class: 'niz-poruka' }, `🔥 ${padez(niz, 'дан', 'дана', 'дана')} заредом!`),
      pogresna.length > 0 && el('button', {
        class: 'dugme', onclick: () => pokreni({ pitanja: pogresna }),
      }, `🔁 Понови погрешна (${pogresna.length})`),
      k.izDnevnog
        ? el('button', {
          class: 'dugme sporedno',
          onclick: () => { trenutni = ekranPredmeti; istorija.length = 0; istorija.push(ekranProfili); ekranPredmeti(); },
        }, 'Назад на предмете')
        : el('button', {
          class: 'dugme sporedno',
          onclick: () => { trenutni = ekranLekcije; istorija.length = 0; istorija.push(ekranProfili, ekranPredmeti); ekranLekcije(); },
        }, 'Ново пропитивање'),
      el('button', { class: 'dugme sporedno', onclick: () => uDom(ekranProfili) }, '🏠 Почетна')));
  if (ocena === 5) konfete();
}

// ---------- start ----------

(async function start() {
  try {
    stanje.index = await ucitajJSON('data/index.json');
  } catch (e) {
    prikazi('Школица', el('p', { class: 'greska' }, 'Не могу да учитам податке. Провери интернет и покушај поново.'));
    console.error(e);
    return;
  }
  uDom(ekranProfili);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(() => {
      // unapred skini sve lekcije da bi radilo i bez interneta
      const fajlovi = stanje.index.profili.flatMap((p) => p.predmeti.flatMap((pr) => pr.lekcije.map((l) => l.fajl)));
      fajlovi.forEach((f) => fetch(f).catch(() => {}));
    }).catch((e) => console.warn('SW:', e));
  }
})();
