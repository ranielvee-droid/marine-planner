#!/usr/bin/env python3
"""
Builds the static TTF fonts embedded in PDF exports (src/lib/pdf/fonts/).

Why: fontkit (used by pdf-lib) can read WOFF2 but cannot subset its transformed glyph tables, and
@fontsource only ships WOFF2. This instances the variable Atkinson Hyperlegible Next at wght 400
and 700, merges the latin and latin-ext subsets, and writes plain TrueType files.

Developer tool only (not part of the app or the build). Needs fontTools and brotli:
    python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools brotli
    /tmp/ft/bin/python scripts/make-pdf-fonts.py
The fonts are SIL OFL 1.1 (no reserved font name); src/lib/pdf/fonts/OFL.txt carries the licence.
"""
import os
import tempfile

from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'node_modules', '@fontsource-variable', 'atkinson-hyperlegible-next', 'files')
OUT = os.path.join(ROOT, 'src', 'lib', 'pdf', 'fonts')
VARIATION_TABLES = ('STAT', 'MVAR', 'HVAR', 'avar', 'fvar', 'gvar')


def build(weight: int, style: str, tmp: str) -> None:
    parts = []
    for subset in ('latin', 'latin-ext'):
        font = TTFont(os.path.join(SRC, f'atkinson-hyperlegible-next-{subset}-wght-normal.woff2'))
        static = instancer.instantiateVariableFont(font, {'wght': weight}, updateFontNames=False)
        static.flavor = None
        for table in VARIATION_TABLES:
            if table in static:
                del static[table]
        path = os.path.join(tmp, f'{subset}-{weight}.ttf')
        static.save(path)
        parts.append(path)
    merged = Merger().merge(parts)
    merged.flavor = None
    names = merged['name']
    for name_id in (2, 4, 6, 16, 17):
        names.removeNames(nameID=name_id)
    for platform, encoding, language in ((3, 1, 0x409), (1, 0, 0)):
        names.setName(style, 2, platform, encoding, language)
        names.setName(f'Atkinson Hyperlegible Next {style}', 4, platform, encoding, language)
        names.setName(f'AtkinsonHyperlegibleNext-{style}', 6, platform, encoding, language)
    if style == 'Bold':
        merged['OS/2'].usWeightClass = 700
        merged['OS/2'].fsSelection = (merged['OS/2'].fsSelection & ~0x40) | 0x20
        merged['head'].macStyle |= 1
    merged.save(os.path.join(OUT, f'AtkinsonHyperlegibleNext-{style}.ttf'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        build(400, 'Regular', tmp)
        build(700, 'Bold', tmp)
    print('wrote', OUT)
