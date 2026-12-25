# Navigation tools: methods, sources and decisions

> **Cross-check only. Doesn't replace official methods, publications or ECDIS.**

Eight tools added on 25 Dec 2026. The celestial core they build on is in `method.md`.
Calculations: `src/lib/astro/{riseSet,noon}.ts` and `src/lib/bridge/{cpa,squat,tide,passage}.ts` (no screen code, no network).
Screens: `src/features/navigation/tools`, pictures: `src/features/navigation/pictures`. Every tool lists its working step by step.

| Tool | Method | Checked against |
|---|---|---|
| Sun and Moon times | The moment the altitude crosses the limit: Sun 90° 50′ from the zenith, civil twilight 6° below the horizon, nautical 12°, Moon upper limb with 34′ refraction, her own semi-diameter and parallax. Sea level unless the height of eye is switched on | More than 250 times worked out separately by astronomy-engine: Sun and twilight within 20 s, Moon 40 s, phases 3 min. Both use the same planetary theory, so the printed almanac stays the independent check |
| Noon sight | The Sun on the meridian of a moving ship, then latitude from zenith distance and declination. Without a sextant altitude it gives the time and the altitude to expect | Sights made from known positions |
| Polaris | Altitude corrected for the place of Polaris on her circle round the pole; also the gyro error from her true bearing. Northern hemisphere only | Sights made from known positions |
| Star finder | Altitude and bearing of all bodies. Three are proposed: 15° to 70° high, at least 40° apart, bright ones first. Star time is the middle between civil and nautical twilight | The almanac core |
| CPA and trial manoeuvre | Relative motion from two plots on a flat sea. The turn or speed change is instant and the contact keeps her course and speed | 200 random meetings stepped through in time |
| Squat and clearance | Barrass's simple formulas: Cb × V² ÷ 100 in open water, twice that in a confined channel | Worked by hand |
| Tide | Cosine curve between high and low water; the rule of twelfths beside it | Published worked examples of both methods |
| Great circle | A sphere on which one minute is one mile; vertex, waypoints and the rhumb line (Mercator sailing) | A separate vector method, 300 random pairs |

## Decisions made for the owner

- **No limit is made up.** Least CPA, least clearance, draught and block coefficient are empty until entered, then remembered. Without a limit the app shows no "over" or "under".
- Only the noon sight and Polaris are saved to the navigation log. The other six are for planning.
- Sun and Moon times are for one fixed position. The time of noon does allow for the ship's run.
- The land in the great-circle picture is a sketch (Natural Earth, public domain, 1:110 million). It is not a chart and does not check the track for land, ice or shallow water.

## Limits to know

- Air can shift sunrise and sunset by a minute or more; at high latitudes by much more.
- A trial manoeuvre leaves out the ship's turning circle and the time to change speed, so the actual CPA differs.
- Squat formulas are estimates. The ship's own table comes first.
- Tide tools fit a regular tide. Ports with double high waters or long stands, and secondary ports, need the tide tables.
- Great-circle distances can differ from ECDIS by up to about 0.5 %, because ECDIS uses the ellipsoid.

## Not confirmed from an official page

These come from general knowledge, because the official pages could not be opened while building. Please check them against your own books:

- nautical twilight at 12° below the horizon;
- a ship with Cb over 0.70 sinks more by the bow, under 0.70 more by the stern;
- the warning when the depth is under 1.1 times the draught.

Definitions of sunrise, civil twilight and moonrise, the two squat formulas, the cosine tide formula and the twelfths were confirmed from search results of published sources.

## Left for later

Distance, speed and time with ETA; noon report; unit conversions.
