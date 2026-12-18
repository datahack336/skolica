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

const $ekran = document.getElementById('ekran');
const $naslov = document.getElementById('naslov');
const $nazad = document.getElementById('nazad');
const $desno = document.getElementById('traka-desno');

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
  $ekran.replaceChildren(...sadrzaj.filter((x) => x instanceof Node));
  window.scrollTo(0, 0);
}

function idi(ekranFn) {
  istorija.push(trenutni);
  trenutni = ekranFn;
  ekranFn();
}
let trenutni = null;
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

// ---------- čuvanje napretka (po profilu, u localStorage) ----------

function kljucNapretka() { return 'skolica:' + stanje.profil.id; }

function napredak() {
  try {
    const n = JSON.parse(localStorage.getItem(kljucNapretka()));
    if (n && n.lekcije && n.pogresna) return n;
  } catch (_) { /* oštećen zapis — počni ispočetka */ }
  return { lekcije: {}, pogresna: {} };
}

function sacuvaj(n) {
  try { localStorage.setItem(kljucNapretka(), JSON.stringify(n)); } catch (_) { /* privatni režim */ }
}

function zapamtiOdgovor(pitanje, tacno) {
  const n = napredak();
  if (tacno) delete n.pogresna[pitanje.kljuc];
  else n.pogresna[pitanje.kljuc] = true;
  sacuvaj(n);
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
  document.documentElement.style.removeProperty('--boja');
  prikazi('Школица',
    el('p', { class: 'podnaslov' }, 'Ко се пропитује?'),
    el('div', { class: 'mreza' },
      stanje.index.profili.map((p) => el('button', {
        class: 'kartica',
        onclick: () => { stanje.profil = p; idi(ekranPredmeti); },
      },
      el('span', { class: 'ikona' }, p.emoji || '🙂'),
      el('span', { class: 'ime' }, p.ime),
      el('span', { class: 'opis' }, p.razred + '. разред'))),
    ),
  );
}

function primeniProfil() {
  const p = stanje.profil;
  document.body.classList.toggle('mali', p.razred <= 2);
  if (p.boja) document.documentElement.style.setProperty('--boja', p.boja);
}

function ekranPredmeti() {
  primeniProfil();
  const p = stanje.profil;
  if (!p.predmeti.length) {
    prikazi(p.ime, el('p', { class: 'prazno' }, 'Још нема унетих предмета.'));
    return;
  }
  prikazi(p.ime,
    el('p', { class: 'podnaslov' }, 'Изабери предмет'),
    el('div', { class: 'mreza' },
      p.predmeti.map((pr) => el('button', {
        class: 'kartica',
        onclick: () => { stanje.predmet = pr; stanje.izabrane = new Set(); idi(ekranLekcije); },
      },
      el('span', { class: 'ikona' }, pr.emoji || '📘'),
      el('span', { class: 'ime' }, pr.naziv),
      el('span', { class: 'opis' }, brojLekcija(pr.lekcije.length)))),
    ),
  );
}

function brojLekcija(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return n + ' лекција';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' лекције';
  return n + ' лекција';
}

function ekranLekcije() {
  primeniProfil();
  const pr = stanje.predmet;
  const n = napredak();
  const izab = stanje.izabrane;

  const start = el('button', { class: 'dugme', onclick: () => pokreni() }, 'Крени! 🚀');
  const osvezi = () => {
    start.disabled = izab.size === 0;
    sveBox.checked = izab.size === pr.lekcije.length && pr.lekcije.length > 0;
  };

  const sveBox = el('input', {
    type: 'checkbox',
    onchange: (e) => {
      izab.clear();
      if (e.target.checked) pr.lekcije.forEach((l) => izab.add(l.id));
      $ekran.querySelectorAll('.lekcija:not(.sve) input').forEach((cb) => { cb.checked = e.target.checked; });
      osvezi();
    },
  });

  const redovi = pr.lekcije.map((l) => {
    const rez = n.lekcije[pr.id + '/' + l.id];
    const znacka = rez
      ? el('span', { class: 'znacka' + (rez.najbolje >= 90 ? ' dobro' : '') },
        (rez.najbolje >= 90 ? '✓ ' : '') + rez.najbolje + '%')
      : el('span', { class: 'znacka' }, l.brojPitanja ? l.brojPitanja + ' пит.' : '');
    return el('label', { class: 'lekcija' },
      el('input', {
        type: 'checkbox',
        checked: izab.has(l.id),
        onchange: (e) => { e.target.checked ? izab.add(l.id) : izab.delete(l.id); osvezi(); },
      }),
      el('span', { class: 'naziv' }, l.naziv),
      znacka);
  });

  const dugmadBroja = [[10, '10'], [20, '20'], [0, 'Сва']].map(([v, t]) => el('button', {
    class: stanje.broj === v ? 'izabrano' : '',
    onclick: (e) => {
      stanje.broj = v;
      e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.remove('izabrano'));
      e.target.classList.add('izabrano');
    },
  }, t));

  const prefiks = pr.id + '/';
  const brojPogresnih = Object.keys(n.pogresna).filter((k) => k.startsWith(prefiks)).length;

  prikazi(pr.naziv,
    el('p', { class: 'podnaslov' }, 'Штиклирај лекције које хоћеш да пропиташ'),
    el('div', { class: 'lista' },
      pr.lekcije.length > 1 && el('label', { class: 'lekcija sve' }, sveBox, el('span', { class: 'naziv' }, 'Све лекције')),
      redovi),
    el('p', { class: 'podnaslov', style: 'margin-top:24px' }, 'Колико питања?'),
    el('div', { class: 'izbor-broja' }, dugmadBroja),
    start,
    brojPogresnih > 0 && el('button', {
      class: 'dugme sporedno',
      onclick: () => pokreni({ samoPogresna: true }),
    }, `Понови погрешна (${brojPogresnih})`),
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
    prikazi(pr.naziv, el('p', { class: 'prazno' }, 'Нема питања за изабране лекције.'));
    return;
  }
  // mešanje ponuđenih odgovora kod ABC pitanja
  for (const q of skup) {
    if (q.tip === 'abc') q.redosled = promesaj(q.ponudjeno.map((_, i) => i));
  }
  // ponavljanje grešaka ne menja "najbolji rezultat" lekcije
  stanje.kviz = { pitanja: skup, i: 0, odgovori: [], ponavljanje: samoPogresna || !!pitanja };
  if (trenutni === ekranKviz || trenutni === ekranRezultat) { trenutni = ekranKviz; ekranKviz(); }
  else idi(ekranKviz);
}

function ekranKviz() {
  const k = stanje.kviz;
  if (k.i >= k.pitanja.length) { trenutni = ekranRezultat; ekranRezultat(); return; }
  const q = k.pitanja[k.i];
  const mali = stanje.profil.razred <= 2;

  const dalje = el('button', {
    class: 'dugme', hidden: true,
    onclick: () => { zaustaviGovor(); k.i++; ekranKviz(); },
  }, k.i + 1 < k.pitanja.length ? 'Даље ›' : 'Види резултат 🏁');
  const povratna = el('div');

  const zabelezi = (tacno) => {
    k.odgovori[k.i] = { q, tacno };
    zapamtiOdgovor(q, tacno);
  };

  const prikaziPovratnu = (tacno, dodatak) => {
    const pohvale = ['Браво!', 'Тачно!', 'Супер!', 'Одлично!', 'Тако је!'];
    const uteha = ['Није тачно.', 'Ово није добро.', 'Ништа зато, учимо!'];
    povratna.replaceChildren(el('div', { class: 'povratna ' + (tacno ? 'tacno' : 'netacno') },
      el('strong', {}, (tacno ? '✅ ' : '❌ ') + izaberi(tacno ? pohvale : uteha)),
      dodatak,
      q.objasnjenje && el('div', {}, q.objasnjenje)));
    dalje.hidden = false;
    dalje.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  let odgovorEl;
  let tekstZaCitanje = q.pitanje;

  if (q.tip === 'abc' || q.tip === 'tn') {
    const opcije = q.tip === 'abc'
      ? q.redosled.map((orig, poz) => ({ tekst: q.ponudjeno[orig], tacna: orig === q.tacno, slovo: 'абвгде'[poz] }))
      : [{ tekst: 'Тачно', tacna: q.tacno === true }, { tekst: 'Нетачно', tacna: q.tacno === false }];
    if (q.tip === 'abc') tekstZaCitanje += '. ' + opcije.map((o) => o.slovo + ': ' + o.tekst).join('. ');
    const dugmad = opcije.map((o) => el('button', {
      class: 'odgovor',
      onclick: (e) => {
        dugmad.forEach((b, idx) => {
          b.disabled = true;
          if (opcije[idx].tacna) b.classList.add('tacan');
        });
        if (!o.tacna) e.currentTarget.classList.add('pogresan');
        zabelezi(o.tacna);
        const tacnaOpcija = opcije.find((x) => x.tacna);
        prikaziPovratnu(o.tacna, !o.tacna && el('div', {}, 'Тачан одговор: ', el('b', {}, tacnaOpcija.tekst)));
      },
    }, o.slovo && el('span', { class: 'slovo' }, o.slovo + ')'), o.tekst));
    odgovorEl = el('div', { class: 'odgovori' + (q.tip === 'tn' ? ' dva' : '') }, dugmad);
  } else if (q.tip === 'upis') {
    const unos = el('input', {
      class: 'upis', type: 'text', placeholder: 'Упиши одговор…',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false',
      enterkeyhint: 'done', lang: 'sr',
    });
    const proveri = el('button', { class: 'dugme' }, 'Провери');
    const uradi = () => {
      if (!unos.value.trim()) { unos.focus(); return; }
      const r = proveriUpis(unos.value, q.prihvaceno);
      unos.disabled = true;
      proveri.hidden = true;
      unos.classList.add(r.tacno ? 'tacan' : 'pogresan');
      zabelezi(r.tacno);
      if (r.tacno) {
        prikaziPovratnu(true, !r.tacnoIspisano && el('div', { class: 'napomena' }, 'Пази како се пише: ', el('b', {}, r.ocekivano)));
      } else {
        const priznaj = el('button', {
          class: 'dugme sporedno malo',
          onclick: () => {
            unos.classList.replace('pogresan', 'tacan');
            zabelezi(true);
            prikaziPovratnu(true, el('div', {}, 'Тачан одговор: ', el('b', {}, r.ocekivano)));
          },
        }, 'Знао сам, куцао сам другачије');
        prikaziPovratnu(false, [el('div', {}, 'Тачан одговор: ', el('b', {}, r.ocekivano)), priznaj]);
      }
    };
    proveri.addEventListener('click', uradi);
    unos.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); uradi(); } });
    odgovorEl = el('div', {}, unos, proveri);
  } else {
    odgovorEl = el('p', { class: 'greska' }, 'Непознат тип питања: ' + q.tip);
    dalje.hidden = false;
  }

  const zvuk = mali && imaGovor && el('button', {
    class: 'dugme-zvuk', 'aria-label': 'Прочитај питање', hidden: !srpskiGlas(),
    onclick: () => procitaj(tekstZaCitanje),
  }, '🔊');

  prikazi(stanje.predmet.naziv,
    el('div', { class: 'napredak' }, el('div', { style: `width:${(k.i / k.pitanja.length) * 100}%` })),
    el('div', { class: 'pitanje-kutija' },
      el('div', { class: 'pitanje-meta' }, `Питање ${k.i + 1} од ${k.pitanja.length} · ${q.lekcijaNaziv}`),
      el('div', { class: 'pitanje-red' }, el('p', { class: 'pitanje-tekst' }, q.pitanje), zvuk),
      odgovorEl,
      povratna,
      dalje));
  $desno.textContent = `${k.i + 1}/${k.pitanja.length}`;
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

  const zvezde = procenat >= 90 ? '⭐⭐⭐' : procenat >= 70 ? '⭐⭐' : procenat >= 40 ? '⭐' : '💪';
  const poruka = procenat === 100 ? 'Савршено! Све тачно! 🎉'
    : procenat >= 90 ? 'Одлично! Скоро све тачно!'
      : procenat >= 70 ? 'Веома добро! Још мало вежбе.'
        : procenat >= 40 ? 'Добро је, али понови лекцију.'
          : 'Прочитај лекцију још једном, па покушај поново.';

  prikazi('Резултат',
    el('div', { class: 'rezultat pitanje-kutija' },
      el('div', { class: 'zvezde' }, zvezde),
      el('p', { class: 'broj' }, `${tacnih} / ${ukupno}`),
      el('p', { class: 'poruka' }, poruka),
      pogresna.length > 0 && el('button', {
        class: 'dugme', onclick: () => pokreni({ pitanja: pogresna }),
      }, `Понови погрешна (${pogresna.length})`),
      el('button', {
        class: 'dugme sporedno',
        onclick: () => { trenutni = ekranLekcije; istorija.length = 0; istorija.push(ekranProfili, ekranPredmeti); ekranLekcije(); },
      }, 'Ново пропитивање'),
      el('button', { class: 'dugme sporedno', onclick: () => uDom(ekranProfili) }, 'Почетна')));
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
