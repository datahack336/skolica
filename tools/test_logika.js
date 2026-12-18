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

  return greske.length
    ? `PALO ${greske.length}/${broj}\n` + greske.join('\n')
    : `OK: svih ${broj} provera prošlo`;
})();
