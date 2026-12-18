// Pokretanje (macOS, bez Node-a):
//   cat logika.js tools/test_logika.js | osascript -l JavaScript -
(function () {
  const greske = [];
  let broj = 0;
  function ocekuj(opis, dobijeno, ocekivano) {
    broj++;
    const a = JSON.stringify(dobijeno), b = JSON.stringify(ocekivano);
    if (a !== b) greske.push(`✗ ${opis}: dobijeno ${a}, očekivano ${b}`);
  }

  ocekuj('preslovljavanje', uCirilicu('Ljiljana Njegoš džep đak'), 'љиљана његош џеп ђак');
  ocekuj('dj -> ђ', uCirilicu('Djordje'), 'ђорђе');
  ocekuj('ćirilica ostaje', uCirilicu('Корен'), 'корен');
  ocekuj('normalizacija', normalizuj('  Koren!  '), 'корен');
  ocekuj('više reči', normalizuj('Stari   vek.'), 'стари век');

  const t = (u, p) => proveriUpis(u, p);
  ocekuj('tačno ćirilicom', t('корен', ['корен']).tacno, true);
  ocekuj('tačno latinicom', t('koren', ['корен']), { tacno: true, tacnoIspisano: true, ocekivano: 'корен' });
  ocekuj('alternativa', t('korjen', ['корен', 'корјен']).tacno, true);
  ocekuj('bez kvačica prihvaćeno', t('cvet i list', ['цвет и лист']).tacno, true);
  ocekuj('bez kvačica: šuma', t('suma', ['шума']), { tacno: true, tacnoIspisano: false, ocekivano: 'шума' });
  ocekuj('greška u kucanju, duga reč', t('fotosinteza', ['фотосинтеза']).tacno, true);
  ocekuj('jedno slovo, duga reč', t('fotosinreza', ['фотосинтеза']).tacnoIspisano, false);
  ocekuj('jedno slovo, duga reč prihvaćeno', t('fotosinreza', ['фотосинтеза']).tacno, true);
  ocekuj('kratka reč bez opraštanja', t('list', ['лист', 'листови']).tacno, true);
  ocekuj('kratka reč pogrešna', t('lisa', ['лист']).tacno, false);
  ocekuj('pogrešno', t('stablo', ['корен']).tacno, false);
  ocekuj('prazno', t('   ', ['корен']).tacno, false);
  ocekuj('broj', t('1389.', ['1389']).tacno, true);
  ocekuj('levenštajn', levenstajn('корен', 'кoрен'.replace('o', 'о')), 0);
  ocekuj('mešanje čuva elemente', promesaj([1, 2, 3, 4]).sort().join(), '1,2,3,4');

  // ---- izbor pitanja iz fonda ----
  let seme = 7;
  const rnd = () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647; };
  const fond = [];
  for (let i = 0; i < 40; i++) fond.push({ kljuc: 'q' + i, tip: i < 18 ? 'abc' : i < 28 ? 'tn' : 'upis' });
  const izbor = izaberiPitanja(fond, 10, {}, 100, rnd);
  const tipovi = (niz) => niz.reduce((o, q) => { o[q.tip] = (o[q.tip] || 0) + 1; return o; }, {});
  ocekuj('izbor: tačan broj', izbor.length, 10);
  ocekuj('izbor: bez ponavljanja', new Set(izbor).size, 10);
  const t10 = tipovi(izbor);
  ocekuj('izbor: odnos tipova (abc 4–5, tn 2–3, upis 3)', [t10.abc >= 4 && t10.abc <= 5, t10.tn >= 2 && t10.tn <= 3, t10.upis, t10.abc + t10.tn], [true, true, 3, 7]);
  ocekuj('izbor: sva kad traži više', izaberiPitanja(fond, 50, {}, 100, rnd).length, 40);
  ocekuj('izbor: 0 = sva', izaberiPitanja(fond, 0, {}, 100, rnd).length, 40);

  // pogrešna pitanja skoro uvek uđu, skoro viđena retko
  const stat = {};
  for (let i = 0; i < 40; i++) stat['q' + i] = { videno: 1, dan: 100 };
  stat.q3 = { videno: 2, dan: 100, pogresno: true };
  stat.q30 = { videno: 1, dan: 100, pogresno: true };
  let pogresnaUsla = 0;
  for (let p = 0; p < 200; p++) {
    const iz = izaberiPitanja(fond, 10, stat, 100, rnd).map((q) => q.kljuc);
    if (iz.includes('q3')) pogresnaUsla++;
    if (iz.includes('q30')) pogresnaUsla++;
  }
  ocekuj('izbor: pogrešna imaju prednost (>80%)', pogresnaUsla > 320, true);

  const stat2 = {};
  for (let i = 0; i < 40; i++) stat2['q' + i] = { videno: 1, dan: i % 2 ? 80 : 100 }; // parna viđena danas, neparna pre 20 dana
  let davnih = 0;
  for (let p = 0; p < 200; p++) davnih += izaberiPitanja(fond, 10, stat2, 100, rnd).filter((q) => +q.kljuc.slice(1) % 2).length;
  ocekuj('izbor: davno viđena imaju prednost', davnih / 2000 > 0.65, true);

  // grupa: najviše jedno pitanje iz iste grupe
  const sGrupom = fond.map((q, i) => (i < 6 ? Object.assign({}, q, { grupa: 'g' }) : q));
  let dupla = 0;
  for (let p = 0; p < 100; p++) if (izaberiPitanja(sGrupom, 20, {}, 100, rnd).filter((q) => q.grupa === 'g').length > 1) dupla++;
  ocekuj('izbor: grupa se ne ponavlja', dupla, 0);
  const maloFond = [{ kljuc: 'a', tip: 'tn', grupa: 'g' }, { kljuc: 'b', tip: 'tn', grupa: 'g' }, { kljuc: 'c', tip: 'tn' }];
  ocekuj('izbor: grupa popušta kad nema dovoljno', izaberiPitanja(maloFond, 2, {}, 1, rnd).length, 2);

  // ---- novi tipovi ----
  ocekuj('praznine', parsirajPraznine('По {Миносу} зове се {минојска}.'),
    [{ tekst: 'По ' }, { odgovor: 'Миносу' }, { tekst: ' зове се ' }, { odgovor: 'минојска' }, { tekst: '.' }]);
  ocekuj('praznine na početku', parsirajPraznine('{Кносос} је град.')[0], { odgovor: 'Кносос' });
  const gr = parsirajGresku('Микену је открио {Еванс Артур|Хајнрих Шлиман}.');
  ocekuj('greška: reči', gr.filter((r) => r.rec).map((r) => r.rec), ['Микену', 'је', 'открио', 'Еванс Артур']);
  ocekuj('greška: označena', gr.find((r) => r.greska), { rec: 'Еванс Артур', ispravno: 'Хајнрих Шлиман', greska: true });
  ocekuj('greška: tačka posle', gr[gr.length - 1], { znak: '.' });
  ocekuj('isti niz', [istiNiz([1, 2], [1, 2]), istiNiz([2, 1], [1, 2])], [true, false]);
  ocekuj('isti skup', [istiSkup([2, 0], [0, 2]), istiSkup([0], [0, 2]), istiSkup([0, 1], [0, 2])], [true, false, false]);
  let uvekDrugacije = true;
  for (let p = 0; p < 50; p++) if (istiNiz(promesajDrugacije(['а', 'б', 'в']), ['а', 'б', 'в'])) uvekDrugacije = false;
  ocekuj('promešaj drugačije', uvekDrugacije, true);

  ocekuj('težina: neviđeno', tezinaPitanja(undefined, 10), 3);
  ocekuj('težina: pogrešno', tezinaPitanja({ videno: 1, pogresno: true, dan: 10 }, 10), 5);
  ocekuj('težina: danas viđeno', tezinaPitanja({ videno: 1, dan: 10 }, 10), 0.5);

  return greske.length
    ? `PALO ${greske.length}/${broj}\n` + greske.join('\n')
    : `OK: svih ${broj} provera prošlo`;
})();
