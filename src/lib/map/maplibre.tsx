import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import { Protocol } from 'pmtiles'
import { layers, namedFlavor } from '@protomaps/basemaps'
import type { MapProps, MapProvider } from './types'

// One-time protocol registration so maplibre can read pmtiles:// URLs.
let registered = false
function ensureProtocol() {
  if (registered) return
  const protocol = new Protocol()
  maplibregl.addProtocol('pmtiles', protocol.tile)
  registered = true
}

// Where the PMTiles archive lives. Override at build time via VITE_PMTILES_URL.
// Default points at the Protomaps public demo file (whole planet, ~100GB
// range-served, fine for prototyping).
const PMTILES_URL =
  import.meta.env.VITE_PMTILES_URL ??
  'https://demo-bucket.protomaps.com/v4.pmtiles'

function buildStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    glyphs:
      'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sprite:
      'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      protomaps: {
        type: 'vector',
        url: `pmtiles://${PMTILES_URL}`,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
      },
    },
    // @protomaps/basemaps v5: layers(sourceName, flavor).
    layers: layers('protomaps', namedFlavor('light')),
  }
}

function MapLibreMap({
  viewport,
  pins,
  children,
  className,
  style,
  onViewportChange,
}: MapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<Map<string | number, maplibregl.Marker>>(new Map())

  // Init once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    ensureProtocol()
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildStyle(),
      center: [viewport.center.lng, viewport.center.lat],
      zoom: viewport.zoom,
      attributionControl: { compact: true },
    })
    mapRef.current = map

    if (onViewportChange) {
      map.on('moveend', () => {
        const c = map.getCenter()
        onViewportChange({
          center: { lat: c.lat, lng: c.lng },
          zoom: map.getZoom(),
        })
      })
    }

    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current.clear()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Recenter on viewport prop change (without disturbing in-flight pans).
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const cur = map.getCenter()
    if (
      Math.abs(cur.lat - viewport.center.lat) > 1e-6 ||
      Math.abs(cur.lng - viewport.center.lng) > 1e-6 ||
      Math.abs(map.getZoom() - viewport.zoom) > 1e-3
    ) {
      map.easeTo({
        center: [viewport.center.lng, viewport.center.lat],
        zoom: viewport.zoom,
        duration: 400,
      })
    }
  }, [viewport.center.lat, viewport.center.lng, viewport.zoom])

  // Sync pins. Diffed by id so we don't churn DOM on every render.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const next = new Map<string | number, maplibregl.Marker>()
    for (const spec of pins) {
      const existing = markersRef.current.get(spec.id)
      const el = existing?.getElement() ?? document.createElement('div')
      el.className = 'll-pin'
      el.style.background = spec.color
      el.style.borderColor = spec.borderColor ?? 'rgba(255,255,255,0.85)'
      el.title = spec.title ?? ''
      el.onclick = spec.onClick ?? null
      const marker =
        existing ??
        new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([spec.position.lng, spec.position.lat])
          .addTo(map)
      if (existing) {
        marker.setLngLat([spec.position.lng, spec.position.lat])
      }
      next.set(spec.id, marker)
      markersRef.current.delete(spec.id)
    }
    // Anything left in the old map was removed from props.
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = next
  }, [pins])

  return (
    <div
      className={className}
      style={{ position: 'relative', ...style }}
    >
      <div
        ref={containerRef}
        style={{ position: 'absolute', inset: 0 }}
      />
      {children}
    </div>
  )
}

export const maplibreProvider: MapProvider = {
  name: 'maplibre',
  Map: MapLibreMap,
}
