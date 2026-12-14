"""
TEST-ONLY generator of de421-reference.json: apparent places from JPL DE421 computed with the
Skyfield library (MIT) and the DE421 file shipped in the skyfield-data package. This is a third,
fully independent reference (numerical integration, not VSOP87/ELP) used by de421.test.ts.

    python3 -m venv venv && venv/bin/pip install skyfield skyfield-data
    venv/bin/python3 src/lib/astro/testing/make-de421-reference.py > src/lib/astro/testing/de421-reference.json

Instants: the same as instants.ts. TT = UTC + 69.184 s (the app's choice); sidereal time for UT1 = UTC.
Stars: Hipparcos J2000 places and proper motions read from src/lib/astro/data/stars.ts.
"""
import json, os, re, datetime
from skyfield.api import load, load_file, Star
from skyfield_data import get_skyfield_data_path

ROOT = os.path.dirname(os.path.abspath(__file__))
eph = load_file(os.path.join(get_skyfield_data_path(), 'de421.bsp'))
ts = load.timescale(builtin=True)
earth = eph['earth']
bodies = {'sun': eph['sun'], 'moon': eph['moon'], 'venus': eph['venus'], 'mars': eph['mars'],
          'jupiter': eph['jupiter barycenter'], 'saturn': eph['saturn barycenter']}

def instants():
    start = datetime.datetime(2024, 1, 1, tzinfo=datetime.timezone.utc)
    out = []
    for i in range(42):
        day = round(i * 2556 / 41)
        for h in (0, 6, 12, 18):
            out.append(start + datetime.timedelta(days=day, hours=h))
    return out

TABLE = [datetime.datetime(2026, 1, 15, 0), datetime.datetime(2026, 4, 10, 6), datetime.datetime(2026, 6, 21, 12),
         datetime.datetime(2026, 9, 23, 18), datetime.datetime(2026, 12, 15, 12)]
TABLE = [d.replace(tzinfo=datetime.timezone.utc) for d in TABLE]

def jd_utc(d):
    return (d - datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)).total_seconds() / 86400 + 2440587.5

src = open(os.path.join(ROOT, '..', 'data', 'stars.ts')).read()
stars = []
for m in re.finditer(r"name: '([^']+)'.*?raHours: ([-\d.]+), decDeg: ([-\d.]+), pmRaCosDecMas: ([-\d.]+), pmDecMas: ([-\d.]+)", src):
    stars.append((m.group(1), Star(ra_hours=float(m.group(2)), dec_degrees=float(m.group(3)),
                                   ra_mas_per_year=float(m.group(4)), dec_mas_per_year=float(m.group(5)))))
assert len(stars) == 58

def record(d, with_stars):
    jd = jd_utc(d)
    t = ts.tt_jd(jd + 69.184 / 86400)
    obs = earth.at(t)
    row = {'utc': d.strftime('%Y-%m-%dT%H:%M:%SZ'), 'gast': ts.ut1_jd(jd).gast * 15, 'bodies': {}}
    for name, b in bodies.items():
        ra, dec, dist = obs.observe(b).apparent().radec(epoch='date')
        row['bodies'][name] = [round(ra.hours * 15, 9), round(dec.degrees, 9), round(dist.au, 10)]
    if with_stars:
        row['stars'] = {}
        for name, s in stars:
            ra, dec, _ = obs.observe(s).apparent().radec(epoch='date')
            row['stars'][name] = [round(ra.hours * 15, 9), round(dec.degrees, 9)]
    return row

grid = instants()
out = {'generator': 'Skyfield + JPL DE421 (skyfield-data)', 'ttMinusUtc': 69.184,
       'grid': [record(d, i % 16 == 0) for i, d in enumerate(grid)],
       'table': [record(d, True) for d in TABLE]}
print(json.dumps(out, separators=(',', ':')))
