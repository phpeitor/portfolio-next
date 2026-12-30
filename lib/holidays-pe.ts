// National holidays of Peru (public and private sector), as month-day. These
// repeat every year; Holy Thursday and Good Friday are worked out from Easter.
// "Días no laborables" of the public sector are not holidays and not listed.
const FIXED = new Set([
  "1-1", // Año Nuevo
  "5-1", // Día del Trabajo
  "6-7", // Batalla de Arica y Día de la Bandera
  "6-29", // San Pedro y San Pablo
  "7-23", // Día de la Fuerza Aérea
  "7-28", // Fiestas Patrias
  "7-29", // Fiestas Patrias
  "8-6", // Batalla de Junín
  "8-30", // Santa Rosa de Lima
  "10-8", // Combate de Angamos
  "11-1", // Todos los Santos
  "12-8", // Inmaculada Concepción
  "12-9", // Batalla de Ayacucho
  "12-25", // Navidad
])

const DAY = 24 * 60 * 60_000

/** Easter Sunday as UTC midnight (Meeus/Jones/Butcher, Gregorian). */
function easter(year: number): number {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return Date.UTC(year, month - 1, day)
}

/** Whether a calendar date (month 1–12) is a national holiday in Peru. */
export function isPeruHoliday(
  year: number,
  month: number,
  day: number
): boolean {
  if (FIXED.has(`${month}-${day}`)) return true
  const daysToEaster = (easter(year) - Date.UTC(year, month - 1, day)) / DAY
  return daysToEaster === 3 || daysToEaster === 2
}
