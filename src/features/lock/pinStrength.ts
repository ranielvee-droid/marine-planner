/**
 * PIN strength hint (advice only; any valid 4-8 digit PIN is accepted).
 * Flags the PINs people pick most and attackers try first: one repeated digit, a straight run
 * up or down, a repeated pair, years and calendar dates (DDMM, MMDD, DDMMYY, YYYYMMDD ...).
 */

const COMMON = new Set(['1212', '1004', '2000', '6969', '1122', '1313', '4321', '2580', '0852', '147258', '159753', '123123', '112233', '121212'])

function allSame(pin: string): boolean {
  return /^(\d)\1+$/.test(pin)
}

function isStraightRun(pin: string): boolean {
  let up = true
  let down = true
  for (let i = 1; i < pin.length; i++) {
    const diff = (Number(pin[i]) - Number(pin[i - 1]) + 10) % 10
    if (diff !== 1) up = false
    if (diff !== 9) down = false
  }
  return up || down
}

function isRepeatedChunk(pin: string): boolean {
  for (let size = 1; size <= pin.length / 2; size++) {
    if (pin.length % size !== 0) continue
    if (pin.slice(0, size).repeat(pin.length / size) === pin) return true
  }
  return false
}

function isDay(value: string): boolean {
  const n = Number(value)
  return n >= 1 && n <= 31
}

function isMonth(value: string): boolean {
  const n = Number(value)
  return n >= 1 && n <= 12
}

function isYear4(value: string): boolean {
  const n = Number(value)
  return n >= 1940 && n <= 2099
}

function looksLikeDate(pin: string): boolean {
  if (pin.length === 4) {
    if (isYear4(pin)) return true
    const a = pin.slice(0, 2)
    const b = pin.slice(2)
    return (isDay(a) && isMonth(b)) || (isMonth(a) && isDay(b))
  }
  if (pin.length === 6) {
    // DDMMYY, MMDDYY, YYMMDD
    const [a, b, c] = [pin.slice(0, 2), pin.slice(2, 4), pin.slice(4)]
    return (isDay(a) && isMonth(b)) || (isMonth(a) && isDay(b)) || (isMonth(b) && isDay(c))
  }
  if (pin.length === 8) {
    // DDMMYYYY, MMDDYYYY, YYYYMMDD
    const head = pin.slice(0, 4)
    const tail = pin.slice(4)
    if (isYear4(tail)) {
      const a = pin.slice(0, 2)
      const b = pin.slice(2, 4)
      return (isDay(a) && isMonth(b)) || (isMonth(a) && isDay(b))
    }
    if (isYear4(head)) return isMonth(pin.slice(4, 6)) && isDay(pin.slice(6))
  }
  return false
}

/** True when the PIN is easy to guess. Only meaningful for 4-8 digit strings. */
export function isWeakPin(pin: string): boolean {
  if (!/^\d{4,8}$/.test(pin)) return false
  return COMMON.has(pin) || allSame(pin) || isStraightRun(pin) || isRepeatedChunk(pin) || looksLikeDate(pin)
}
