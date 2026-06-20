import { maplibreProvider } from './maplibre'
import type { MapProvider } from './types'

export type {
  LatLng,
  MapViewport,
  MapPinSpec,
  MapProps,
  MapProvider,
} from './types'

// The ONE place that knows about concrete providers.
// Add a provider = add a file + one entry here.
const registry: Record<string, () => MapProvider> = {
  maplibre: () => maplibreProvider,
  // future: google: () => googleProvider, mapbox: () => mapboxProvider, ...
}

let cached: MapProvider | undefined

export function getMapProvider(): MapProvider {
  if (cached) return cached
  const key = import.meta.env.VITE_MAP_PROVIDER ?? 'maplibre'
  const factory = registry[key]
  if (!factory) {
    throw new Error(
      `Unknown MAP_PROVIDER "${key}". Available: ${Object.keys(registry).join(', ')}`,
    )
  }
  cached = factory()
  return cached
}
