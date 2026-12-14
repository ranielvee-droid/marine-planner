/**
 * The 57 selected navigational stars of the Nautical Almanac, numbered as there, plus Polaris
 * (numbered 0 here).
 *
 * Positions: Hipparcos catalogue (ESA 1997, public data), ICRS, propagated by proper motion from
 * the catalogue epoch J1991.25 to J2000.0. The J2000.0 values below are those distributed with the
 * PyEphem package (MIT licence, ephem/stars.py), which computed them from the Hipparcos main
 * catalogue with the Skyfield library. Star names and Bayer designations are facts.
 *
 * Fields:
 * - raHours / decDeg: ICRS right ascension (hours) and declination (degrees) at epoch J2000.0.
 * - pmRaCosDecMas: proper motion in right ascension times cos(dec), milliarcseconds per year.
 * - pmDecMas: proper motion in declination, milliarcseconds per year.
 * - mag: visual magnitude (Hipparcos).
 *
 * Caution (see docs/navigation/method.md, "Limitations"): proper motion is applied linearly.
 * For the bright close binaries Rigil Kentaurus (α Cen A) and Sirius (α CMa A) the Hipparcos
 * motion is the instantaneous motion of the bright component, which curves with the orbit, so
 * their computed places may drift by arcseconds per decade. Check these two against the printed
 * almanac before relying on them.
 */
export interface StarRecord {
  /** Nautical Almanac star number 1–57; 0 for Polaris. */
  readonly no: number
  readonly name: string
  readonly bayer: string
  readonly raHours: number
  readonly decDeg: number
  readonly pmRaCosDecMas: number
  readonly pmDecMas: number
  readonly mag: number
  /** Set for stars whose catalogue motion is known to be an approximation (binaries). */
  readonly caution?: 'binary-orbit'
}

export const STARS = [
  { no: 1, name: 'Alpheratz', bayer: 'α And', raHours: 0.13979405, decDeg: 29.09043197, pmRaCosDecMas: 135.68, pmDecMas: -162.95, mag: 2.07 },
  { no: 2, name: 'Ankaa', bayer: 'α Phe', raHours: 0.43806972, decDeg: -42.30598144, pmRaCosDecMas: 232.76, pmDecMas: -353.64, mag: 2.4 },
  { no: 3, name: 'Schedar', bayer: 'α Cas', raHours: 0.67512237, decDeg: 56.53733107, pmRaCosDecMas: 50.36, pmDecMas: -32.17, mag: 2.24 },
  { no: 4, name: 'Diphda', bayer: 'β Cet', raHours: 0.72649196, decDeg: -17.98660457, pmRaCosDecMas: 232.79, pmDecMas: 32.71, mag: 2.04 },
  { no: 5, name: 'Achernar', bayer: 'α Eri', raHours: 1.62856849, decDeg: -57.23675744, pmRaCosDecMas: 88.02, pmDecMas: -40.08, mag: 0.45 },
  { no: 6, name: 'Hamal', bayer: 'α Ari', raHours: 2.11955753, decDeg: 23.46242310, pmRaCosDecMas: 190.73, pmDecMas: -145.77, mag: 2.01 },
  { no: 7, name: 'Acamar', bayer: 'θ Eri', raHours: 2.97102074, decDeg: -40.30467239, pmRaCosDecMas: -53.53, pmDecMas: 25.71, mag: 2.88 },
  { no: 8, name: 'Menkar', bayer: 'α Cet', raHours: 3.03799227, decDeg: 4.08973396, pmRaCosDecMas: -11.81, pmDecMas: -78.76, mag: 2.54 },
  { no: 9, name: 'Mirfak', bayer: 'α Per', raHours: 3.40538065, decDeg: 49.86117958, pmRaCosDecMas: 24.11, pmDecMas: -26.01, mag: 1.79 },
  { no: 10, name: 'Aldebaran', bayer: 'α Tau', raHours: 4.59867740, decDeg: 16.50930138, pmRaCosDecMas: 62.78, pmDecMas: -189.36, mag: 0.87 },
  { no: 11, name: 'Rigel', bayer: 'β Ori', raHours: 5.24229787, decDeg: -8.20164055, pmRaCosDecMas: 1.87, pmDecMas: -0.56, mag: 0.18 },
  { no: 12, name: 'Capella', bayer: 'α Aur', raHours: 5.27815528, decDeg: 45.99799106, pmRaCosDecMas: 75.52, pmDecMas: -427.13, mag: 0.08 },
  { no: 13, name: 'Bellatrix', bayer: 'γ Ori', raHours: 5.41885085, decDeg: 6.34970223, pmRaCosDecMas: -8.75, pmDecMas: -13.28, mag: 1.64 },
  { no: 14, name: 'Elnath', bayer: 'β Tau', raHours: 5.43819816, decDeg: 28.60745000, pmRaCosDecMas: 23.28, pmDecMas: -174.22, mag: 1.65 },
  { no: 15, name: 'Alnilam', bayer: 'ε Ori', raHours: 5.60355929, decDeg: -1.20191983, pmRaCosDecMas: 1.49, pmDecMas: -1.06, mag: 1.69 },
  { no: 16, name: 'Betelgeuse', bayer: 'α Ori', raHours: 5.91952924, decDeg: 7.40706274, pmRaCosDecMas: 27.33, pmDecMas: 10.86, mag: 0.45 },
  { no: 17, name: 'Canopus', bayer: 'α Car', raHours: 6.39919718, decDeg: -52.69566045, pmRaCosDecMas: 19.99, pmDecMas: 23.67, mag: -0.62 },
  { no: 18, name: 'Sirius', bayer: 'α CMa', raHours: 6.75247697, decDeg: -16.71611569, pmRaCosDecMas: -546.01, pmDecMas: -1223.08, mag: -1.44, caution: 'binary-orbit' },
  { no: 19, name: 'Adhara', bayer: 'ε CMa', raHours: 6.97709679, decDeg: -28.97208374, pmRaCosDecMas: 2.63, pmDecMas: 2.29, mag: 1.5 },
  { no: 20, name: 'Procyon', bayer: 'α CMi', raHours: 7.65503283, decDeg: 5.22499314, pmRaCosDecMas: -716.57, pmDecMas: -1034.58, mag: 0.4 },
  { no: 21, name: 'Pollux', bayer: 'β Gem', raHours: 7.75526397, decDeg: 28.02619865, pmRaCosDecMas: -625.69, pmDecMas: -45.95, mag: 1.16 },
  { no: 22, name: 'Avior', bayer: 'ε Car', raHours: 8.37523211, decDeg: -59.50948307, pmRaCosDecMas: -25.34, pmDecMas: 22.72, mag: 1.86 },
  { no: 23, name: 'Suhail', bayer: 'λ Vel', raHours: 9.13326624, decDeg: -43.43258935, pmRaCosDecMas: -23.21, pmDecMas: 14.28, mag: 2.23 },
  { no: 24, name: 'Miaplacidus', bayer: 'β Car', raHours: 9.21999318, decDeg: -69.71720776, pmRaCosDecMas: -157.66, pmDecMas: 108.91, mag: 1.67 },
  { no: 25, name: 'Alphard', bayer: 'α Hya', raHours: 9.45978980, decDeg: -8.65860253, pmRaCosDecMas: -14.49, pmDecMas: 33.25, mag: 1.99 },
  { no: 26, name: 'Regulus', bayer: 'α Leo', raHours: 10.13953074, decDeg: 11.96720709, pmRaCosDecMas: -249.4, pmDecMas: 4.91, mag: 1.36 },
  { no: 27, name: 'Dubhe', bayer: 'α UMa', raHours: 11.06213019, decDeg: 61.75103324, pmRaCosDecMas: -136.46, pmDecMas: -35.25, mag: 1.81 },
  { no: 28, name: 'Denebola', bayer: 'β Leo', raHours: 11.81766043, decDeg: 14.57206038, pmRaCosDecMas: -499.02, pmDecMas: -113.78, mag: 2.14 },
  { no: 29, name: 'Gienah', bayer: 'γ Crv', raHours: 12.26343617, decDeg: -17.54192948, pmRaCosDecMas: -159.58, pmDecMas: 22.31, mag: 2.58 },
  { no: 30, name: 'Acrux', bayer: 'α Cru', raHours: 12.44330439, decDeg: -63.09909168, pmRaCosDecMas: -35.37, pmDecMas: -14.73, mag: 0.77 },
  { no: 31, name: 'Gacrux', bayer: 'γ Cru', raHours: 12.51943314, decDeg: -57.11321175, pmRaCosDecMas: 27.94, pmDecMas: -264.33, mag: 1.59 },
  { no: 32, name: 'Alioth', bayer: 'ε UMa', raHours: 12.90048595, decDeg: 55.95982123, pmRaCosDecMas: 111.74, pmDecMas: -8.99, mag: 1.76 },
  { no: 33, name: 'Spica', bayer: 'α Vir', raHours: 13.41988313, decDeg: -11.16132203, pmRaCosDecMas: -42.5, pmDecMas: -31.73, mag: 0.98 },
  { no: 34, name: 'Alkaid', bayer: 'η UMa', raHours: 13.79234379, decDeg: 49.31326512, pmRaCosDecMas: -121.23, pmDecMas: -15.56, mag: 1.85 },
  { no: 35, name: 'Hadar', bayer: 'β Cen', raHours: 14.06372347, decDeg: -60.37303932, pmRaCosDecMas: -33.96, pmDecMas: -25.06, mag: 0.61 },
  { no: 36, name: 'Menkent', bayer: 'θ Cen', raHours: 14.11137457, decDeg: -36.36995451, pmRaCosDecMas: -519.29, pmDecMas: -517.87, mag: 2.06 },
  { no: 37, name: 'Arcturus', bayer: 'α Boo', raHours: 14.26102001, decDeg: 19.18241038, pmRaCosDecMas: -1093.45, pmDecMas: -1999.4, mag: -0.05 },
  { no: 38, name: 'Rigil Kentaurus', bayer: 'α Cen', raHours: 14.66013779, decDeg: -60.83397588, pmRaCosDecMas: -3678.19, pmDecMas: 481.84, mag: -0.01, caution: 'binary-orbit' },
  { no: 39, name: 'Zubenelgenubi', bayer: 'α Lib', raHours: 14.84797587, decDeg: -16.04177819, pmRaCosDecMas: -105.69, pmDecMas: -69.0, mag: 2.75 },
  { no: 40, name: 'Kochab', bayer: 'β UMi', raHours: 14.84509068, decDeg: 74.15550496, pmRaCosDecMas: -32.29, pmDecMas: 11.91, mag: 2.07 },
  { no: 41, name: 'Alphecca', bayer: 'α CrB', raHours: 15.57813004, decDeg: 26.71469307, pmRaCosDecMas: 120.38, pmDecMas: -89.44, mag: 2.22 },
  { no: 42, name: 'Antares', bayer: 'α Sco', raHours: 16.49012803, decDeg: -26.43200250, pmRaCosDecMas: -10.16, pmDecMas: -23.21, mag: 1.06 },
  { no: 43, name: 'Atria', bayer: 'α TrA', raHours: 16.81108191, decDeg: -69.02771505, pmRaCosDecMas: 17.85, pmDecMas: -32.92, mag: 1.91 },
  { no: 44, name: 'Sabik', bayer: 'η Oph', raHours: 17.17296871, decDeg: -15.72491023, pmRaCosDecMas: 41.16, pmDecMas: 97.65, mag: 2.43 },
  { no: 45, name: 'Shaula', bayer: 'λ Sco', raHours: 17.56014444, decDeg: -37.10382115, pmRaCosDecMas: -8.9, pmDecMas: -29.95, mag: 1.62 },
  { no: 46, name: 'Rasalhague', bayer: 'α Oph', raHours: 17.58224183, decDeg: 12.56003481, pmRaCosDecMas: 110.08, pmDecMas: -222.61, mag: 2.08 },
  { no: 47, name: 'Eltanin', bayer: 'γ Dra', raHours: 17.94343608, decDeg: 51.48889500, pmRaCosDecMas: -8.52, pmDecMas: -23.05, mag: 2.24 },
  { no: 48, name: 'Kaus Australis', bayer: 'ε Sgr', raHours: 18.40286620, decDeg: -34.38461611, pmRaCosDecMas: -39.61, pmDecMas: -124.05, mag: 1.79 },
  { no: 49, name: 'Vega', bayer: 'α Lyr', raHours: 18.61564903, decDeg: 38.78369185, pmRaCosDecMas: 201.02, pmDecMas: 287.46, mag: 0.03 },
  { no: 50, name: 'Nunki', bayer: 'σ Sgr', raHours: 18.92109048, decDeg: -26.29672225, pmRaCosDecMas: 13.87, pmDecMas: -52.65, mag: 2.05 },
  { no: 51, name: 'Altair', bayer: 'α Aql', raHours: 19.84638864, decDeg: 8.86832203, pmRaCosDecMas: 536.82, pmDecMas: 385.54, mag: 0.76 },
  { no: 52, name: 'Peacock', bayer: 'α Pav', raHours: 20.42746051, decDeg: -56.73509009, pmRaCosDecMas: 7.71, pmDecMas: -86.15, mag: 1.94 },
  { no: 53, name: 'Deneb', bayer: 'α Cyg', raHours: 20.69053187, decDeg: 45.28033800, pmRaCosDecMas: 1.56, pmDecMas: 1.55, mag: 1.25 },
  { no: 54, name: 'Enif', bayer: 'ε Peg', raHours: 21.73643281, decDeg: 9.87501126, pmRaCosDecMas: 30.02, pmDecMas: 1.38, mag: 2.38 },
  { no: 55, name: 'Alnair', bayer: 'α Gru', raHours: 22.13721819, decDeg: -46.96097539, pmRaCosDecMas: 127.6, pmDecMas: -147.91, mag: 1.73 },
  { no: 56, name: 'Fomalhaut', bayer: 'α PsA', raHours: 22.96084626, decDeg: -29.62223601, pmRaCosDecMas: 329.22, pmDecMas: -164.22, mag: 1.17 },
  { no: 57, name: 'Markab', bayer: 'α Peg', raHours: 23.07934827, decDeg: 15.20526441, pmRaCosDecMas: 61.1, pmDecMas: -42.56, mag: 2.49 },
  { no: 0, name: 'Polaris', bayer: 'α UMi', raHours: 2.53030100, decDeg: 89.26410949, pmRaCosDecMas: 44.22, pmDecMas: -11.74, mag: 1.97 },
] as const satisfies readonly StarRecord[]

export type StarName = (typeof STARS)[number]['name']
