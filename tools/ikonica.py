"""Pravi PNG ikonice (plava pozadina, beli kvadratić sa kvačicom) bez spoljnih biblioteka.
Pokretanje: python3 tools/ikonica.py
"""
import struct
import zlib
from pathlib import Path

PLAVA = (79, 124, 255)
ZUTA = (255, 200, 61)
BELA = (255, 255, 255)
ZELENA = (34, 165, 89)


def piksel(x, y, n):
    u, v = x / n, y / n
    # pozadina: blagi prelaz plave
    t = v * 0.25
    boja = tuple(int(c * (1 - t) + 40 * t) for c in PLAVA)
    # beli "list papira"
    if 0.24 < u < 0.76 and 0.18 < v < 0.82:
        boja = BELA
        # žuta traka na vrhu
        if v < 0.3:
            boja = ZUTA
        # kvačica: dve debele duži
        d1 = abs((v - 0.58) - (u - 0.36)) / 1.414  # silazni deo
        d2 = abs((v - 0.66) + (u - 0.44)) / 1.414  # uzlazni deo
        if (d1 < 0.04 and 0.33 < u < 0.46 and 0.52 < v < 0.7) or (d2 < 0.04 and 0.42 < u < 0.68 and 0.4 < v < 0.7):
            boja = ZELENA
    return boja


def png(n, putanja):
    redovi = b''.join(b'\x00' + b''.join(bytes(piksel(x, y, n)) for x in range(n)) for y in range(n))

    def deo(tip, podaci):
        return struct.pack('>I', len(podaci)) + tip + podaci + struct.pack('>I', zlib.crc32(tip + podaci) & 0xFFFFFFFF)

    sadrzaj = b'\x89PNG\r\n\x1a\n' + deo(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) \
        + deo(b'IDAT', zlib.compress(redovi, 9)) + deo(b'IEND', b'')
    Path(putanja).write_bytes(sadrzaj)


if __name__ == '__main__':
    koren = Path(__file__).resolve().parent.parent / 'ikonice'
    koren.mkdir(exist_ok=True)
    for n in (180, 512):
        png(n, koren / f'ikonica-{n}.png')
    print('OK')
