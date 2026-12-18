"""Proverava da li su data/index.json i svi fajlovi lekcija ispravni.
Pokretanje: python3 tools/proveri.py   (izlazni kod 1 ako ima grešaka)
"""
import json
import re
import sys
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
ID = re.compile(r'^[a-z0-9][a-z0-9-]*$')
JEDINICE = re.compile(r'(?<![A-Za-z])(km|m|cm|mm|kg|g|l|°C)(?![A-Za-z])')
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
        elif tip == 'vise':
            p, t = q.get('ponudjeno'), q.get('tacni')
            if not isinstance(p, list) or not 3 <= len(p) <= 7 or len(set(p)) != len(p):
                greske.append(f'{m}: "ponudjeno" mora imati 3–7 različitih odgovora')
            elif not isinstance(t, list) or not t or len(set(t)) != len(t) or not all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < len(p) for i in t):
                greske.append(f'{m}: "tacni" mora biti lista indeksa u "ponudjeno"')
            elif len(t) == len(p):
                greske.append(f'{m}: bar jedan ponuđeni odgovor mora biti netačan')
        elif tip == 'redosled':
            st = q.get('stavke')
            if not isinstance(st, list) or not 3 <= len(st) <= 7 or len(set(st)) != len(st) or not all(str(x).strip() for x in st):
                greske.append(f'{m}: "stavke" mora imati 3–7 različitih stavki (u tačnom redosledu)')
        elif tip == 'praznine':
            tekst = q.get('tekst', '')
            odg = re.findall(r'\{([^}]+)\}', tekst)
            if not odg or '{' in re.sub(r'\{[^}]+\}', '', tekst) or '}' in re.sub(r'\{[^}]+\}', '', tekst):
                greske.append(f'{m}: "tekst" mora imati bar jednu prazninu {{реч}}')
            elif not isinstance(q.get('visak', []), list) or set(q.get('visak', [])) & set(odg):
                greske.append(f'{m}: "visak" mora biti lista reči koje nisu tačni odgovori')
        elif tip == 'greska':
            tekst = q.get('tekst', '')
            g = re.findall(r'\{([^|}]+)\|([^}]+)\}', tekst)
            if len(g) != 1 or tekst.count('{') != 1:
                greske.append(f'{m}: "tekst" mora imati tačno jednu grešku {{погрешно|тачно}}')
            elif g[0][0].strip() == g[0][1].strip():
                greske.append(f'{m}: pogrešno i tačno moraju da se razlikuju')
        else:
            greske.append(f'{m}: nepoznat tip "{tip}"')
        if 'grupa' in q and not (isinstance(q['grupa'], str) and ID.match(q['grupa'])):
            greske.append(f'{m}: "grupa" mora biti ASCII malim slovima sa crticama')
        tekst = ' '.join(str(x) for x in [q.get('pitanje') or '', q.get('objasnjenje') or '', q.get('tekst') or ''] + list(q.get('ponudjeno') or []) + list(q.get('prihvaceno') or []) + list(q.get('stavke') or []) + list(q.get('visak') or []))
        tekst = JEDINICE.sub('', tekst)  # мерне јединице као у уџбенику (km, °C)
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
