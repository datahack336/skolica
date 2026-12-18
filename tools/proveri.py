"""Proverava da li su data/index.json i svi fajlovi lekcija ispravni.
Pokretanje: python3 tools/proveri.py   (izlazni kod 1 ako ima grešaka)
"""
import json
import re
import sys
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
ID = re.compile(r'^[a-z0-9][a-z0-9-]*$')
LATINICA = re.compile(r'[A-Za-zČĆŠŽĐčćšžđ]')
greske, upozorenja = [], []


def proveri_lekciju(putanja, lek, strani_jezik=False):
    try:
        d = json.loads((KOREN / putanja).read_text(encoding='utf-8'))
    except FileNotFoundError:
        greske.append(f'{putanja}: fajl ne postoji')
        return
    except json.JSONDecodeError as e:
        greske.append(f'{putanja}: neispravan JSON ({e})')
        return
    pit = d.get('pitanja')
    if not isinstance(pit, list) or not pit:
        greske.append(f'{putanja}: nema pitanja')
        return
    ids = set()
    for q in pit:
        m = f"{putanja} [{q.get('id')}]"
        if not q.get('id') or q['id'] in ids:
            greske.append(f'{m}: id nedostaje ili se ponavlja')
        ids.add(q.get('id'))
        if not str(q.get('pitanje', '')).strip():
            greske.append(f'{m}: prazno pitanje')
        tip = q.get('tip')
        if tip == 'abc':
            p = q.get('ponudjeno')
            if not isinstance(p, list) or not 2 <= len(p) <= 6:
                greske.append(f'{m}: "ponudjeno" mora imati 2–6 odgovora')
            elif not isinstance(q.get('tacno'), int) or isinstance(q.get('tacno'), bool) or not 0 <= q['tacno'] < len(p):
                greske.append(f'{m}: "tacno" mora biti indeks u "ponudjeno"')
            elif len(set(p)) != len(p):
                greske.append(f'{m}: ponuđeni odgovori se ponavljaju')
        elif tip == 'tn':
            if not isinstance(q.get('tacno'), bool):
                greske.append(f'{m}: "tacno" mora biti true/false')
        elif tip == 'upis':
            p = q.get('prihvaceno')
            if not isinstance(p, list) or not p or not all(str(x).strip() for x in p):
                greske.append(f'{m}: "prihvaceno" mora biti neprazna lista')
        else:
            greske.append(f'{m}: nepoznat tip "{tip}"')
        if 'grupa' in q and not (isinstance(q['grupa'], str) and ID.match(q['grupa'])):
            greske.append(f'{m}: "grupa" mora biti ASCII malim slovima sa crticama')
        tekst = ' '.join(str(x) for x in [q.get('pitanje'), q.get('objasnjenje')] + list(q.get('ponudjeno') or []) + list(q.get('prihvaceno') or []))
        if not strani_jezik and LATINICA.search(tekst):
            upozorenja.append(f'{m}: ima latiničnih slova (sve treba da bude ćirilicom)')
    if lek.get('brojPitanja') not in (None, len(pit)):
        upozorenja.append(f"{putanja}: brojPitanja u index.json je {lek.get('brojPitanja')}, a u fajlu {len(pit)}")


def main():
    idx = json.loads((KOREN / 'data/index.json').read_text(encoding='utf-8'))
    ukupno = 0
    for prof in idx.get('profili', []):
        for k in ('id', 'ime', 'razred'):
            if k not in prof:
                greske.append(f'profil bez polja "{k}": {prof}')
        for pr in prof.get('predmeti', []):
            if not ID.match(pr.get('id', '')):
                greske.append(f"predmet id \"{pr.get('id')}\" mora biti malim latiničnim slovima bez razmaka")
            vidjeni = set()
            for lek in pr.get('lekcije', []):
                if not ID.match(lek.get('id', '')) or lek['id'] in vidjeni:
                    greske.append(f"lekcija id \"{lek.get('id')}\" neispravan ili se ponavlja u predmetu {pr.get('id')}")
                vidjeni.add(lek.get('id'))
                proveri_lekciju(lek.get('fajl', ''), lek, 'engleski' in pr.get('id', ''))
                ukupno += 1
    for u in upozorenja:
        print('⚠ ', u)
    for g in greske:
        print('✗ ', g)
    print(f'Provereno lekcija: {ukupno}. Grešaka: {len(greske)}, upozorenja: {len(upozorenja)}.')
    sys.exit(1 if greske else 0)


if __name__ == '__main__':
    main()
