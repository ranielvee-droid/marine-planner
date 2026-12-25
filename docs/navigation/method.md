# Celestial navigation core: methods, conventions and limits

> **Cross-check only. Doesn't replace official methods, publications or ECDIS.**
> Every navigation tool in the app shows this sentence (`CROSS_CHECK_NOTICE` in `src/lib/astro/steps.ts`).
> The app is a second opinion beside the Nautical Almanac, the sight reduction tables and the ship's
> own systems. When they disagree, the official method wins and the difference is investigated.

Code: `src/lib/astro/` (pure TypeScript, no UI, no network). Validation: `docs/navigation/almanac-check.md`.
The Sun and Moon, noon, Polaris, star, CPA, squat, tide and great-circle tools: `docs/navigation/tools.md`.

## 1. What the module does

| Area | File | Gives |
|---|---|---|
| Almanac | `almanac.ts`, `ephemeris.ts` | GHA and Dec of the Sun, Moon, Venus, Mars, Jupiter, Saturn; GHA Aries; SHA and Dec of the 57 navigational stars and Polaris; SD and HP of the Sun and Moon; HP of the planets; equation of time; meridian passage |
| Altitude corrections | `corrections.ts` | Hs → Ho: index error, dip, refraction, semi-diameter, parallax, each as a step |
| Sight reduction | `sightReduction.ts` | Hc, Zn, intercept, the position line; fix from 2 or more lines (least squares, running fix, error ellipse); latitude by meridian altitude; latitude by Polaris |
| Azimuth | `azimuth.ts` | Time azimuth; amplitude (celestial and visible horizon); gyro error; compass error and deviation |
| Time | `time.ts` | UTC, zone time, LMT, chronometer error; ΔT |
| Formatting | `angles.ts` | `formatDM` (`123° 45.6′`), latitude, longitude, declination, hour angle, bearing helpers |

Every calculation returns its working as a list of steps (`{ key, label, value, num?, unit? }`) so
the screen can show expandable working and the log can keep it. Warnings (low altitude, poor angle
of cut, a large intercept and so on) come back as plain sentences.

## 2. Signs and naming

- Latitude and declination: north positive, south negative. Shown named: `45° 12.3′ N`, `S 16° 43.1′`.
- Longitude: **east positive, west negative**. So LHA = GHA + longitude (= GHA − west longitude).
- GHA, SHA, LHA, right ascension, azimuths and bearings: 0° to 360°.
- Altitude corrections and intercepts: arc-minutes; 1′ = 1 nautical mile.
- Index error: positive **on the arc** (the sextant reads high; subtract), negative **off the arc** (add).
- Zone description (ZD): the hours to **add** to zone time to get UTC. West of Greenwich it is positive
  (+5 at 75° W), east negative (−8 at 120° E). Fractional zones are allowed (−05:30).
- Chronometer error: positive = **fast** (subtract), negative = slow (add).
- Gyro error = true − gyro. The gyro reads **LOW** when its bearing is less than the true bearing
  (error positive: add it to gyro bearings), **HIGH** when more.
- Compass error = true − compass, named **E** when the true bearing is greater. Variation east positive.
  Deviation = compass error − variation, named E/W the same way.
- Amplitude: named **E** (rising) or **W** (setting), then **N** or **S** like the declination, e.g.
  `E 12.3° N` = true bearing 077.7°.

## 3. Time and ΔT

Three time scales are involved:

- **UTC**: what the chronometer, GPS and radio time signals give. All inputs are UTC.
- **UT1**: the time kept by the Earth's rotation. Hour angles (GHA) depend on UT1. UT1 = UTC + DUT1,
  where DUT1 is kept within ±0.9 s by leap seconds and broadcast with time signals.
  **Default: DUT1 = 0 (UT1 taken as UTC)**, the everyday navigation convention. The worst case,
  0.9 s, moves every GHA by 0.23′. DUT1 has been around a tenth of a second or less in recent years.
  The almanac functions accept `dut1Seconds` for a closer comparison.
- **TT** (Terrestrial Time): the uniform time the ephemerides run on. TT is an atomic time scale:
  TT = UTC + 32.184 s + the number of leap seconds (37 since 1 January 2017). So **TT − UTC = 69.184 s**
  is known exactly; no forecast of the Earth's rotation is needed.
  **ΔT = TT − UT1 = 69.184 s − DUT1.**

The leap-second table in `time.ts` starts in 1999. For older dates ΔT falls back to the Espenak &
Meeus polynomial supplied with astronomy-engine (only so that old dates still work).

If the IERS announces a new leap second, add it to `LEAP_SECONDS` in `time.ts`. Missing one would
make TT off by 1 s: the Moon would move by about 0.01′ and nothing else measurably. If leap seconds
stop (as decided for 2035) and DUT1 grows past a second, DUT1 must then be entered.

astronomy-engine has its own ΔT model; the app never uses it. It hands astronomy-engine UT1 and TT
explicitly (a test checks that changing astronomy-engine's ΔT model changes nothing).

## 4. The almanac

### Definitions

As in the Nautical Almanac:

- GHA Aries = Greenwich **apparent** sidereal time (measured from the true equinox of date).
- SHA = 360° − apparent right ascension (true equinox and equator of date).
- GHA of a body = GHA Aries − RA (= GHA Aries + SHA).
- Dec = apparent geocentric declination.

"Apparent" means the direction in which the body is seen from the Earth's centre at that instant,
after light travel time, aberration (the Earth's motion), precession and nutation.

### Sun and planets

1. **Heliocentric positions** of the Earth, Venus, Mars, Jupiter and Saturn come from the VSOP87
   planetary theory (Bretagnon & Francou, 1988), version B: series of periodic terms giving
   longitude, latitude and distance from the Sun. The app carries a truncated copy
   (`data/vsop87b.ts`, 2,427 terms, generated by `data/generate-vsop.mjs` from the full published
   series). Truncation keeps every term larger than 3×10⁻⁸ rad (about 0.006″) over ±100 years
   (larger thresholds for Jupiter and Saturn, whose errors are seen from farther away). Measured
   effect on the geocentric places over 2024–2030: under 0.004′.
2. **Frame**: the VSOP87 ecliptic of J2000 is turned to the J2000 equator with the rotation published
   with VSOP87.
3. **Geocentric vector**: planet at (t − light time) minus Earth at t, with the light time iterated
   (the method of Meeus, *Astronomical Algorithms*, chapter 33). The Sun sits at the origin of the
   heliocentric frame, so its geocentric vector is minus the Earth's.
4. **Aberration**: the direction is shifted by the Earth's velocity divided by the speed of light
   (classical aberration; the next-order term is below 0.002″).
5. **Precession and nutation** to the true equator and equinox of date: IAU 2006 precession and
   IAU 2000B nutation, through astronomy-engine's `Rotation_EQJ_EQD`.
6. **GHA Aries** (`ephemeris.ts`, `ghaAriesDeg`): the Earth Rotation Angle from UT1, plus the IAU 2006
   polynomial in TT that turns it into Greenwich mean sidereal time (IERS Conventions 2010), plus
   the equation of the equinoxes (nutation in longitude × cos obliquity).

### Moon

astronomy-engine's lunar theory: an adaptation, by Montenbruck & Pfleger (*Astronomy on the Personal
Computer*), of the Improved Lunar Ephemeris / E. W. Brown's theory. The app evaluates it at
(t − light time, about 1.3 s). For the Moon the annual aberration and the Earth's own motion during
the light time cancel, so only the light time is applied. Then precession and nutation as above.

### Why not astronomy-engine for everything

The brief asked for astronomy-engine as the primary ephemeris *if its accuracy is enough*. Tested
against JPL's DE421 over 2024–2030, astronomy-engine's own planet positions (built for ±1′) were off by
up to 0.15′ for Venus and 0.33′ for Saturn: not good enough for a 0.1′ target. Its Moon (0.05′),
precession, nutation and sidereal time are good, and are used. The Sun and planets use the
truncated VSOP87 described above (0.007′ or better against DE421).

### Stars

- **Catalogue**: the Hipparcos catalogue (ESA 1997), in the ICRS frame, positions at epoch J2000.0
  and proper motions, for the 57 navigational stars (numbered as in the Nautical Almanac) and Polaris.
  The J2000 values are those distributed with PyEphem (MIT licence), which derived them from the
  Hipparcos main catalogue. Star names are facts; no almanac text is used.
- **Proper motion**: applied as a straight-line motion on the sky from J2000 to the date (as a vector,
  so it works near the pole).
- **Aberration, precession, nutation**: as for the planets.
- **Neglected**: annual parallax (largest for Rigil Kentaurus, 0.76″ = 0.013′), light bending by the
  Sun (0.004″ more than 90° from the Sun), radial velocity.

### Semi-diameter and parallax

- Sun: SD = 959.63″ / R, HP = 8.794″ / R, R = Sun's distance in au (Meeus ch. 55 and 40). SD is
  about 16.3′ in early January and 15.7′–15.8′ in early July.
- Moon: HP = arcsin(6378.14 km / distance) (Meeus ch. 47); SD = 358 473 400″ / distance in km
  (Meeus ch. 55), i.e. about 0.2725 × HP.
- Venus and Mars: HP = 8.794″ / distance in au (up to about 0.5′ for Venus near inferior conjunction).
  Given for Jupiter and Saturn too, where it is below 0.05′ and is not applied.

### Equation of time

EoT = GHA of the Sun − 15° × (UT − 12 h), converted to time (1° = 4 minutes): apparent solar time
minus mean solar time. Positive when the Sun crosses the meridian before 12:00 mean time (early
November, about +16½ minutes); negative in February (about −14 minutes). The Sun's meridian
passage at Greenwich is at 12h − EoT; `meridianPassage()` finds it for any longitude and body by
iterating on LHA = 0.

## 5. Altitude corrections (Hs → Ho)

In order (`correctAltitude`):

1. **Index correction** IC = −IE.
2. **Dip** = −1.76′ × √(height of eye in metres): the standard sea-horizon dip used with the almanac
   (it includes average terrestrial refraction).
   Ha (apparent altitude) = Hs + IC + dip.
3. **Refraction**, Bennett's formula (G. G. Bennett, 1982, as given in Meeus ch. 16):
   R = cot(Ha + 7.31 / (Ha + 4.4)) arc-minutes, Ha in degrees, for 10 °C and 1010 hPa. For other
   conditions it is multiplied by (P / 1010) × (283 / (273 + T)), P in hPa, T in °C. It gives 34.5′
   on the horizon, 5.4′ at 10°, 1.7′ at 30°, 1.0′ at 45°, 0 at 90°; accurate to about 0.07′.
   Below 5° the result carries a warning: refraction there depends on the actual atmosphere.
4. **Semi-diameter**: + SD for the lower limb, − SD for the upper limb. The Moon's SD is **augmented**:
   the observer is nearer the Moon than the Earth's centre is, by about the Earth's radius × sin(altitude),
   so SD′ = SD × (1 + sin HP × sin H). (Up to +0.3′ with the Moon high.)
5. **Parallax in altitude**: sin p = sin HP × cos H, where H = Ha − R. For small HP this is HP × cos H.
   Applied for the Sun, Moon, Venus and Mars.

Ho = Ha − R ± SD + p. Every term is a step.

Not modelled (limitations): the phase of Venus and Mars (the almanac's "additional corrections"),
irradiation, the Earth's oblateness in the Moon's parallax (up to about 0.2′ at high latitudes),
abnormal refraction and dip.

## 6. Sight reduction (intercept method)

1. GHA and Dec for the UT of the sight (stars: GHA = GHA Aries + SHA).
2. LHA = GHA + longitude (east +), 0°–360°.
3. **sin Hc = sin L sin d + cos L cos d cos LHA**.
4. **Zn = atan2(−cos d sin LHA, cos L sin d − sin L cos d cos LHA)**, brought to 0°–360°. The
   two-argument arctangent puts the azimuth in the right quadrant in every case (LHA 0°–180°: body
   west of the meridian; 180°–360°: east). Steps show the azimuth angle Z too, e.g. `N 123.4° W`.
5. **Intercept = Ho − Hc** in arc-minutes = nautical miles. Positive: **toward** the body.
6. **Position line**: through the intercept point (the DR moved the intercept along Zn, or away from
   it) at right angles to Zn. `lopEndpoints()` gives two ends for plotting.

Warnings: intercept over 30 nm (rework from a better position, or let the fix iterate), Hc above 85°
(plot a circle, not a line), a body in the zenith (no azimuth), a latitude near a pole.

### Fix from two or more lines

`fixFromLops` works in a flat local frame (east and north in nautical miles about the first line's
point, longitude scaled by the cosine of the mid-latitude), which is accurate for the few tens of
miles involved. Each line is the set of points x with n · x = n · P, where n = (sin Zn, cos Zn) and P
is the intercept point. The fix minimises the sum of squared distances from the lines (ordinary
least squares; with two lines it is the exact intersection). Returned with it:

- the distance of the fix from each line (residuals), their RMS and the largest;
- the angle of cut (smallest and largest pair). A warning is given when no pair cuts at 30° or more;
- a **1σ error ellipse** from σ² (NᵀN)⁻¹: σ estimated from the residuals when there are 3 or more
  lines; with 2 lines σ is an assumed line accuracy (`lineSigmaNm`, default 1 nm), stated in the steps.

**Running fix**: give `runTo: { utc, courseDeg, speedKn }` and each line is moved along the course
by speed × (fix time − sight time).

`fixFromSights` reduces the sights, fixes, then reduces the sights again from the fix (run back to
each sight's time for a running fix) until the fix moves less than 0.01 nm (at most 5 rounds). This
removes the error of treating curved position circles as straight lines when the DR was poor.

### Latitude by meridian altitude and by Polaris

- Meridian altitude: z = 90° − Ho. Body bearing south: L = d + z; bearing north: L = d − z
  (signed, north positive). Lower meridian passage: L = Ho + (90° − |d|), named like d.
- Polaris: solved directly, not with the almanac's Polaris tables: Newton's method finds the L for
  which sin Ho = sin L sin d + cos L cos d cos LHA. The steps show the correction to Ho, which is what
  the tables' a₀ + a₁ + a₂ − 1° approximate.

## 7. Azimuth, amplitude and gyro error

- **Time azimuth**: the body's true azimuth at the UT of the bearing from LHA, Dec and latitude, with
  the same Zn formula as sight reduction. Works for the Sun, Moon, planets and stars. A warning is
  given above 30° altitude, where small alignment errors in the bearing grow.
- **Amplitude** (`amplitude`): sin A = sin d / cos L, true amplitude with the body's **centre on the
  celestial horizon** (true altitude 0°). True bearing: rising N 090° − A, rising S 090° + A, setting N
  270° + A, setting S 270° − A. Refused when the body does not rise or set; warning above 60° latitude.

### The visible-horizon convention for amplitudes (owner to confirm)

The textbook amplitude is for the centre on the **celestial** horizon. At sea the Sun is usually
observed when its **lower limb is about half a diameter above the visible horizon**: then the centre is
2 × SD ≈ 32′ above the visible horizon, i.e. 32′ − dip above the sensible horizon, and refraction (about
29′–30′ there) brings the true altitude of the centre to within a few minutes of 0°. For example, with
a height of eye of 25 m it is about −6′.

`amplitudeObservation` takes the convention used on the bridge (`convention`):

| `convention` | Centre's height above the visible horizon |
|---|---|
| `celestial` (default) | — (true altitude 0°, the textbook amplitude) |
| `lowerLimbHalfDiameter` | 2 × SD |
| `lowerLimbOnVisible` | SD |
| `centreOnVisible` | 0 |

For the visible-horizon cases it works out the true altitude of the centre (− dip − refraction +
parallax, with the height of eye), computes the bearing at that altitude exactly with
cos Z = (sin d − sin L sin h) / (cos L cos h), and shows the difference from the amplitude bearing as a
**correction step**. Nothing is silently ignored. The size of the correction grows with latitude.
For the Sun at the June solstice and a 15 m height of eye:

| Latitude | "Lower limb half a diameter above" (centre about 5′ below the celestial horizon) | "Centre on the visible horizon" (centre about 43′ below) |
|---|---|---|
| 0° | 0.00° | 0.00° |
| 20° | 0.03° | 0.29° |
| 40° | 0.08° | 0.70° |
| 55° | 0.16° | 1.43° |

So the "half a diameter" practice makes the textbook amplitude good to about 0.1° in most latitudes,
while taking the bearing with the centre on the visible horizon and *not* correcting it would give a
gyro error wrong by most of a degree in higher latitudes. The result also includes the time azimuth at the given UT as a cross-check, and warns
if the body is more than 2° from the horizon at that time.

### Gyro and compass error

- Gyro error = true − gyro, named LOW/HIGH as in section 2. Warning above 3°.
- Compass error = true − compass; magnetic bearing = true − variation; deviation = compass error −
  variation. Each named E/W.
- `gyroErrorByTimeAzimuth` and `gyroErrorByAmplitude` do the whole check in one call, with optional
  compass bearing and variation.

## 8. Accuracy and validation

Summary (full tables in `almanac-check.md`):

| | Max difference, 2024–2030 |
|---|---|
| App vs independent implementation (astronomia: full VSOP87, ELP/MPP02, Meeus methods), 168 instants | Sun, planets, Aries, stars ≤ 0.01′; Moon ≤ 0.05′ (limits 0.1′ and 0.2′) |
| App vs JPL DE421 (Skyfield), 173 instants | Sun, planets, Aries ≤ 0.007′; Moon ≤ 0.04′; stars ≤ 0.002′ on the sky |

How independent is the cross-check? The independent implementation shares nothing with the app
except the star catalogue numbers and the VSOP87 theory (the app evaluates its own truncated copy,
astronomia the full series). It differs in sidereal time (IAU 1982 vs 2006), precession (IAU 1976
vs 2006), nutation (IAU 1980 vs 2000B), aberration formulas, and uses a different lunar theory
(ELP/MPP02 vs Brown). Because the planetary theory is shared, the DE421 comparison (a numerical
integration by JPL) was added as a third reference.

The printed **Nautical Almanac** check (owner's rule: 5 dates, within 0.2′) is set up in
`almanac-check.md`, with empty columns to fill in on board.

Tests (`npx vitest run src/lib/astro`):

- `crossCheck.test.ts`: the 168-instant comparison with the limits above.
- `de421.test.ts`: the DE421 comparison.
- `almanac.test.ts`: sanity checks: the Sun's Dec at equinoxes and solstices (instants from
  astronomia), GHA Aries rate 15.041°/h, Polaris Dec 89.3°–89.4°, Sun SD in January and July, Moon
  HP range, equation of time, ΔT handling.
- `corrections.test.ts`: dip, refraction, parallax and SD worked by hand.
- `sightReduction.test.ts`: symmetric cases, all quadrants against astronomia's horizontal
  conversion, three full worked sights (Sun, Aldebaran, Moon) with simulated sextant readings,
  multi-star fix, iteration from a poor DR, running fix, meridian altitude and Polaris.
- `azimuth.test.ts`: amplitude formula (and A = d at L = 0), gyro and compass naming, worked gyro
  error by time azimuth and by amplitude (celestial and visible horizon).
- `almanacCheckDoc.test.ts`: `almanac-check.md` is regenerated from the code and must match it.

## 9. Limitations (read before relying on a result)

- **Rigil Kentaurus and Sirius** are close binaries. Their Hipparcos proper motion is applied as a
  straight line, but the bright star's real path curves with the orbit, so their places may drift by
  arcseconds per decade from the truth. They are marked `caution: 'binary-orbit'`; check them against
  the printed almanac before use (they are in the 5-date table).
- Venus and Mars phase corrections, irradiation and the Moon's oblateness parallax are not applied
  (section 5).
- Refraction below 5° and abnormal dip are not predictable by any formula.
- The position-line plane approximation is for distances of tens of miles; `fixFromSights` iterates
  to remove it.
- DUT1 defaults to 0 (section 3).
- Intended period: about 2000–2050 (VSOP87 truncation chosen for ±100 years; leap-second table from
  1999). Outside it the results degrade gracefully but are not validated.

## 10. Licences

- **astronomy-engine** 2.1.19 (MIT, Don Cross), runtime dependency, no network use: lunar theory,
  precession-nutation rotation, nutation for the equation of the equinoxes, the pre-1999 ΔT polynomial.
- **astronomia** 4.3.1 (MIT, Sonia Keys and commenthol), **devDependency only**: the independent
  implementation for tests, and the source of the VSOP87B coefficients that `generate-vsop.mjs`
  truncates into `data/vsop87b.ts` (the VSOP87 series themselves are published scientific data).
- Star catalogue values: Hipparcos (ESA, public), J2000 values as distributed with PyEphem (MIT).
- The DE421 test fixture was computed once with Skyfield (MIT) and the DE421 file from the
  skyfield-data package; neither is a dependency of the app.

## 11. Decisions for the owner

1. **Amplitude convention** (section 7): which convention does the bridge use: celestial horizon
   (textbook), or "lower limb half a diameter above the visible horizon"? Both are supported; the
   screen should ask, or default to what the owner chooses.
2. **ΔT / DUT1** (section 3): the app uses TT − UTC = 69.184 s exactly and DUT1 = 0. Should the screen
   offer a DUT1 field (from the radio time signal), or keep UT1 = UTC?
3. **Binary stars** (section 9): keep Sirius and Rigil Kentaurus available with a caution, or hide
   them until the onboard almanac check confirms them?
4. **Line accuracy** for the error ellipse with two lines (default 1 nm).
