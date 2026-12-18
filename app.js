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
  document.querySelector('meta[name=theme-color]').setAttribute('content', '#f7f5ff');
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

function zvezdiceZa(pct) { return pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0; }

// ---------- čuvanje napretka (po profilu, u localStorage) ----------

function napredak(pid) {
  try {
    const n = JSON.parse(localStorage.getItem('skolica:' + (pid || stanje.profil.id)));
    if (n && n.lekcije && n.pogresna) return n;
  } catch (_) { /* oštećen zapis — počni ispočetka */ }
  return { lekcije: {}, pogresna: {} };
}

function sacuvaj(n) {
  try { localStorage.setItem('skolica:' + stanje.profil.id, JSON.stringify(n)); } catch (_) { /* privatni režim */ }
}

function zapamtiOdgovor(pitanje, tacno) {
  const n = napredak();
  if (tacno) delete n.pogresna[pitanje.kljuc];
  else n.pogresna[pitanje.kljuc] = true;
  sacuvaj(n);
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
  postaviTemu('#6c5ce7');
  prikazi('',
    el('div', { class: 'logo' },
      el('img', { src: 'ikonice/ikonica-512.png', alt: '' }),
      el('h2', {}, 'Школица'),
      el('p', {}, 'Ко учи данас?')),
    el('div', { class: 'profili' },
      stanje.index.profili.map((p) => {
        const n = napredak(p.id);
        const ukupno = p.predmeti.reduce((s, pr) => s + savladano(n, pr), 0);
        return el('button', {
          class: 'profil', style: stilTeme(p.boja || '#6c5ce7', 'p'),
          onclick: () => { stanje.profil = p; idi(ekranPredmeti); },
        },
        el('span', { class: 'avatar' }, p.emoji || '🙂'),
        el('span', { class: 'ime' }, p.ime),
        el('span', { class: 'razred' }, p.razred + '. разред'),
        el('span', { class: 'statistika' }, ukupno ? '⭐ ' + padez(ukupno, 'лекција савладана', 'лекције савладане', 'лекција савладано') : '✨ Хајде да почнемо!'));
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
  prikazi(p.ime,
    el('div', { class: 'pozdrav' },
      el('h2', {}, `${pozdrav}, ${p.ime}! 👋`),
      el('p', {}, 'Шта учимо данас?')),
    el('div', { class: 'predmeti' },
      p.predmeti.map((pr, i) => {
        const t = temaPredmeta(pr, i);
        const gotovo = savladano(n, pr);
        const ukupno = pr.lekcije.length;
        return el('button', {
          class: 'predmet', style: stilTeme(t.boja, 't'),
          onclick: () => { stanje.predmet = pr; stanje.izabrane = new Set(); idi(ekranLekcije); },
        },
        el('span', { class: 'ikona' }, t.emoji),
        el('span', { class: 'ime' }, pr.naziv),
        el('span', {},
          el('span', { class: 'red' }, el('span', {}, padez(ukupno, 'лекција', 'лекције', 'лекција')), el('span', {}, `${gotovo}/${ukupno} ⭐`)),
          el('span', { class: 'traka-napretka', style: 'display:block' }, el('div', { style: `width:${ukupno ? (gotovo / ukupno) * 100 : 0}%` }))));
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
    start.textContent = izab.size === 0 ? 'Изабери лекцију' : `Крени! 🚀`;
    const sve = izab.size === pr.lekcije.length;
    sveCip.textContent = sve ? '✕ Поништи избор' : '☑️ Изабери све';
    sveCip.classList.toggle('aktivan', sve);
  };

  pr.lekcije.forEach((l) => {
    const rez = n.lekcije[pr.id + '/' + l.id];
    let oznaka;
    if (rez) {
      const z = zvezdiceZa(rez.najbolje);
      oznaka = el('span', { class: 'zvezdice', title: rez.najbolje + '%' },
        [0, 1, 2].map((i) => el('span', { class: i < z ? '' : 'prazna' }, '⭐')));
    } else {
      oznaka = el('span', { class: 'novo' }, 'НОВО');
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
    el('div', { class: 'akcije' }, el('div', { class: 'oznaka' }, 'Колико питања?'), segment, start),
  );
  osvezi();
}

async function pokreni({ samoPogresna = false, pitanja = null } = {}) {
  const pr = stanje.predmet;
  let skup = pitanja;
  try {
    if (!skup) {
      const n = napredak();
      const lekcije = samoPogresna
        ? pr.lekcije.filter((l) => Object.keys(n.pogresna).some((k) => k.startsWith(pr.id + '/' + l.id + '/')))
        : pr.lekcije.filter((l) => stanje.izabrane.has(l.id));
      skup = [];
      for (const l of lekcije) {
        const podaci = await ucitajLekciju(l);
        for (const q of podaci.pitanja) {
          const kljuc = pr.id + '/' + l.id + '/' + q.id;
          if (samoPogresna && !n.pogresna[kljuc]) continue;
          skup.push(Object.assign({}, q, { kljuc, lekcijaId: l.id, lekcijaNaziv: l.naziv }));
        }
      }
      skup = promesaj(skup);
      if (!samoPogresna && stanje.broj > 0) skup = skup.slice(0, stanje.broj);
    } else {
      skup = promesaj(skup);
    }
  } catch (e) {
    prikazi('Грешка', el('p', { class: 'greska' }, 'Не могу да учитам питања. Провери интернет и покушај поново.'));
    console.error(e);
    return;
  }
  if (!skup.length) {
    prikazi(pr.naziv, el('p', { class: 'prazno' }, el('span', { class: 'veliki' }, '🤷'), 'Нема питања за изабране лекције.'));
    return;
  }
  for (const q of skup) {
    if (q.tip === 'abc') q.redosled = promesaj(q.ponudjeno.map((_, i) => i));
  }
  // ponavljanje grešaka ne menja "najbolji rezultat" lekcije
  stanje.kviz = { pitanja: skup, i: 0, odgovori: [], niz: 0, ponavljanje: samoPogresna || !!pitanja };
  if (trenutni === ekranKviz || trenutni === ekranRezultat) { trenutni = ekranKviz; ekranKviz(); }
  else idi(ekranKviz);
}

const TIP_NAZIV = { abc: 'Заокружи тачан одговор', tn: 'Тачно или нетачно?', upis: 'Упиши одговор' };

function ekranKviz() {
  const k = stanje.kviz;
  if (k.i >= k.pitanja.length) { trenutni = ekranRezultat; ekranRezultat(); return; }
  const q = k.pitanja[k.i];
  const mali = stanje.profil.razred <= 2;
  let odgovoreno = false;

  const kutija = el('div', { class: 'pitanje-kutija' });
  const mestoPanela = el('div');
  const nizEl = el('span', { class: 'niz' }, k.niz >= 2 ? `🔥 ${k.niz}` : '');

  const zabelezi = (tacno) => {
    k.odgovori[k.i] = { q, tacno };
    zapamtiOdgovor(q, tacno);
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
            zabelezi(true);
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
    el('div', { class: 'lekcija-ime' }, '📄 ' + q.lekcijaNaziv));

  prikazi(stanje.predmet.naziv,
    el('div', { class: 'kviz-vrh' },
      el('div', { class: 'napredak' }, el('div', { style: `width:${(k.i / k.pitanja.length) * 100}%` })),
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
  sacuvaj(n);

  const z = zvezdiceZa(procenat);
  const [naslov, poruka] = procenat === 100 ? ['Савршено! 🎉', 'Све тачно! Ти си шампион!']
    : procenat >= 90 ? ['Одлично! 🌟', 'Скоро све тачно!']
      : procenat >= 70 ? ['Веома добро! 👏', 'Још мало вежбе и биће савршено.']
        : procenat >= 40 ? ['Добро је! 💪', 'Понови грешке, па покушај поново.']
          : ['Ништа зато! 📚', 'Прочитај лекцију још једном, па пробај опет.'];
  const bojaPrstena = procenat >= 70 ? 'var(--zelena)' : procenat >= 40 ? 'var(--zlatna)' : 'var(--crvena)';

  prikazi('Резултат',
    el('div', { class: 'rezultat' },
      el('div', { class: 'zvezde-rez' }, [0, 1, 2].map((i) => el('span', { class: i < z ? '' : 'prazna' }, '⭐'))),
      el('div', { class: 'prsten', style: `--pct:${procenat};--prsten-boja:${bojaPrstena}` },
        el('div', { class: 'unutra' },
          el('div', { class: 'procenat' }, procenat + '%'),
          el('div', { class: 'od' }, `${tacnih} од ${ukupno} тачно`))),
      el('h2', {}, naslov),
      el('p', { class: 'poruka' }, poruka),
      pogresna.length > 0 && el('button', {
        class: 'dugme', onclick: () => pokreni({ pitanja: pogresna }),
      }, `🔁 Понови погрешна (${pogresna.length})`),
      el('button', {
        class: 'dugme sporedno',
        onclick: () => { trenutni = ekranLekcije; istorija.length = 0; istorija.push(ekranProfili, ekranPredmeti); ekranLekcije(); },
      }, 'Ново пропитивање'),
      el('button', { class: 'dugme sporedno', onclick: () => uDom(ekranProfili) }, '🏠 Почетна')));
  if (procenat >= 70) konfete();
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
