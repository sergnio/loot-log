// Age-based pin color. Darkest blue = within the last week, fading toward grey
// at one month, then grey thereafter. HSL keeps the ramp perceptually smooth.

const HUE = 212 // a confident blue
const GREY = '#6b7280'

export function pinColorForAge(foundAt: Date, now = new Date()): string {
  const days = (now.getTime() - foundAt.getTime()) / 86_400_000
  if (days >= 28) return GREY
  if (days < 0) return `hsl(${HUE}, 90%, 40%)` // future-dated: treat as freshest
  if (days < 7) return `hsl(${HUE}, 90%, 40%)`
  if (days < 14) return `hsl(${HUE}, 55%, 55%)`
  if (days < 21) return `hsl(${HUE}, 35%, 65%)`
  if (days < 28) return `hsl(${HUE}, 20%, 72%)`
  return GREY
}
