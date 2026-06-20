// Central Time helpers. All persisted timestamps are UTC. The UI shows them
// in America/Chicago and lets the user edit them as if they were typing local
// time. DST is handled by the IANA tz database via Intl, so we never have to
// special-case CST vs CDT ourselves.

const CENTRAL_TZ = 'America/Chicago'

/** UTC Date -> "YYYY-MM-DDTHH:mm" suitable for <input type="datetime-local">. */
export function utcToCentralInputValue(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CENTRAL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const pick = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  // Intl can emit "24" for midnight in some locales; normalize.
  const hh = pick('hour') === '24' ? '00' : pick('hour')
  return `${pick('year')}-${pick('month')}-${pick('day')}T${hh}:${pick('minute')}`
}

/**
 * "YYYY-MM-DDTHH:mm" (interpreted as Central wall time) -> UTC Date.
 * Works across DST by computing the actual UTC offset at that local instant.
 */
export function centralInputValueToUtc(value: string): Date {
  // Parse the input as if it were UTC, then shift by the Central offset at
  // that instant. Two passes handles the rare DST-fall-back ambiguity safely.
  const naiveUtcMs = Date.parse(`${value}:00Z`)
  const offsetMs = centralOffsetMsAt(naiveUtcMs)
  const firstGuess = naiveUtcMs - offsetMs
  const secondOffset = centralOffsetMsAt(firstGuess)
  return new Date(naiveUtcMs - secondOffset)
}

/** UTC Date -> "Mar 5, 2026, 3:14 PM CST" style label. */
export function formatCentral(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: CENTRAL_TZ,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(date)
}

function centralOffsetMsAt(utcMs: number): number {
  // Trick: format the same instant in Central and in UTC, parse both back as
  // if naive, and subtract. The difference is the offset including DST.
  const d = new Date(utcMs)
  const central = new Intl.DateTimeFormat('en-US', {
    timeZone: CENTRAL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (t: string) => Number(central.find((p) => p.type === t)?.value)
  const hh = get('hour') === 24 ? 0 : get('hour')
  const asNaiveUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    hh,
    get('minute'),
    get('second'),
  )
  return asNaiveUtc - utcMs
}
