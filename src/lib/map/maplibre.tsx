import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import type { MapProps, MapProvider } from './types'

function buildStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution:
          '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
    },
    layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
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
      // If draggability changed we have to recreate — maplibre's Marker
      // takes `draggable` only at construction time.
      const needsRecreate =
        existing !== undefined &&
        existing.isDraggable() !== Boolean(spec.draggable)
      if (existing && needsRecreate) {
        existing.remove()
      }

      const el =
        existing && !needsRecreate
          ? existing.getElement()
          : document.createElement('div')
      el.className = 'll-pin'
      el.style.background = spec.color
      el.style.borderColor = spec.borderColor ?? 'rgba(255,255,255,0.85)'
      el.title = spec.title ?? ''
      // Don't swallow taps on the drag handle.
      el.onclick = spec.draggable ? null : spec.onClick ?? null
      el.style.cursor = spec.draggable ? 'grab' : 'pointer'

      let marker: maplibregl.Marker
      if (existing && !needsRecreate) {
        marker = existing
        marker.setLngLat([spec.position.lng, spec.position.lat])
      } else {
        marker = new maplibregl.Marker({
          element: el,
          anchor: 'bottom',
          draggable: spec.draggable,
        })
          .setLngLat([spec.position.lng, spec.position.lat])
          .addTo(map)
      }
      if (spec.draggable && spec.onDragEnd) {
        // Re-bind every render so the closure has fresh state.
        marker.off('dragend', (marker as any).__llDragHandler)
        const handler = () => {
          const ll = marker.getLngLat()
          spec.onDragEnd!({ lat: ll.lat, lng: ll.lng })
        }
        ;(marker as any).__llDragHandler = handler
        marker.on('dragend', handler)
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
