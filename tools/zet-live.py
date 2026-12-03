#!/usr/bin/env python3
"""Zet de testsite van BarberHB live.

Kopieert klanten/barber-hudai/ (testsite) naar de repo van barberhb.be en haalt
alles tussen <!-- TESTSITE --> en <!-- /TESTSITE --> weg (testlabel, noindex).

Gebruik:  python3 tools/zet-live.py <pad-naar-barberhb-repo>
Daarna in die repo: controleren, committen en pushen.
"""
import os, re, shutil, sys

BRON = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'klanten', 'barber-hudai')
NIET = {'README.md'}                      # blijft eigen per repo
BEHOUD = {'CNAME', '.nojekyll', '.git', 'README.md'}  # nooit aanraken in de live repo
TEST = re.compile(r'[ \t]*<!-- TESTSITE -->.*?<!-- /TESTSITE -->[ \t]*\n?', re.S)


def main(doel):
    doel = os.path.abspath(doel)
    if not os.path.isfile(os.path.join(doel, 'CNAME')):
        sys.exit('Dit lijkt de live repo niet (geen CNAME): ' + doel)
    bron = os.path.abspath(BRON)
    bronbestanden = set()
    for map_, _, bestanden in os.walk(bron):
        for b in bestanden:
            rel = os.path.relpath(os.path.join(map_, b), bron)
            if rel in NIET:
                continue
            bronbestanden.add(rel)
            uit = os.path.join(doel, rel)
            os.makedirs(os.path.dirname(uit), exist_ok=True)
            if rel.endswith('.html'):
                tekst = open(os.path.join(map_, b), encoding='utf-8').read()
                tekst = TEST.sub('', tekst)
                if len(tekst) < 2000:
                    sys.exit('Te klein na opschonen, gestopt: ' + rel)
                open(uit, 'w', encoding='utf-8').write(tekst)
            else:
                shutil.copyfile(os.path.join(map_, b), uit)
    # bestanden die op de testsite weg zijn, ook live weghalen
    for map_, mappen, bestanden in os.walk(doel):
        mappen[:] = [m for m in mappen if m not in BEHOUD]
        for b in bestanden:
            rel = os.path.relpath(os.path.join(map_, b), doel)
            if rel.split(os.sep)[0] in BEHOUD or rel in BEHOUD:
                continue
            if rel not in bronbestanden:
                os.remove(os.path.join(map_, b))
                print('verwijderd:', rel)
    print('ok: testsite gekopieerd naar', doel)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
