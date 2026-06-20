import type { ReactNode } from 'react'

// The contract every map provider must satisfy. The rest of the app depends
// ONLY on this file — never on maplibre, google maps, mapbox, etc. To swap
// providers, write a new module that exports MapProvider, register it in
// ./index.ts, and flip VITE_MAP_PROVIDER. No callers change.

export interface LatLng {
  lat: number
  lng: number
}

export interface MapViewport {
  center: LatLng
  zoom: number
}

/**
 * One pin on the map. Providers translate this into their native marker shape
 * (HTML marker, native canvas pin, image overlay, etc).
 */
export interface MapPinSpec {
  id: string | number
  position: LatLng
  /** Background fill in any CSS color the provider supports. */
  color: string
  /** Optional ring/border color. */
  borderColor?: string
  /** Tooltip / accessible label. */
  title?: string
  /** Called when the user taps/clicks the pin. */
  onClick?: () => void
  /** Whether the user can drag the pin to a new position. */
  draggable?: boolean
  /** Called after a drag completes with the new lat/lng. */
  onDragEnd?: (next: LatLng) => void
}

export interface MapProps {
  viewport: MapViewport
  pins: MapPinSpec[]
  /** Optional overlay rendered above the map (e.g. a "you are here" dot). */
  children?: ReactNode
  className?: string
  style?: React.CSSProperties
  onViewportChange?: (v: MapViewport) => void
}

export interface MapProvider {
  readonly name: string
  /** The map canvas. Must render `pins` and accept new pins reactively. */
  Map: React.ComponentType<MapProps>
}
