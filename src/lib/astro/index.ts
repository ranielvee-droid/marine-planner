/**
 * Celestial navigation core: almanac, altitude corrections, sight reduction, azimuth / amplitude /
 * gyro error, and time conversions. Pure functions, offline, no UI.
 *
 * Load it lazily from screens (`await import('@/lib/astro')`) so the ephemeris code and data stay
 * out of the entry chunk. Methods and limits: docs/navigation/method.md.
 * Every tool built on this must show CROSS_CHECK_NOTICE.
 */
export * from './angles'
export * from './steps'
export * from './time'
export * from './almanac'
export * from './corrections'
export * from './sightReduction'
export * from './azimuth'
export * from './riseSet'
export * from './noon'
