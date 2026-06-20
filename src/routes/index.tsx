import * as React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Map } from '~/components/Map'
import { PinBottomSheet } from '~/components/PinBottomSheet'
import { listPins } from '~/server/pins'
import { pinColorForAge } from '~/lib/pin-color'
import { formatCentral } from '~/lib/time/central'
import type { MapPinSpec, MapViewport } from '~/lib/map'

export const Route = createFileRoute('/')({
  component: Home,
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery({
      queryKey: ['pins'],
      queryFn: () => listPins(),
    })
  },
})

const DEFAULT_VIEWPORT: MapViewport = {
  // Center of CONUS-ish (Kansas) as a sane fallback until geolocation arrives.
  center: { lat: 39.5, lng: -98.35 },
  zoom: 4,
}

function Home() {
  const pinsQuery = useQuery({
    queryKey: ['pins'],
    queryFn: () => listPins(),
  })

  type Coords = { lat: number; lng: number; accuracy: number | null }
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [pendingCoords, setPendingCoords] = React.useState<Coords | null>(null)
  const [currentLocation, setCurrentLocation] = React.useState<Coords | null>(
    null,
  )
  const [viewport, setViewport] = React.useState<MapViewport>(DEFAULT_VIEWPORT)
  const [geoError, setGeoError] = React.useState<string | null>(null)
  const [requestingLocation, setRequestingLocation] = React.useState(false)
  const hasCenteredOnUser = React.useRef(false)

  // Background watch of current location so the home map can re-center the
  // first time we hear back from the GPS, and the Pin button has fresh coords.
  React.useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Geolocation is not available in this browser.')
      return
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
        }
        setCurrentLocation(next)
        setGeoError(null)
        if (!hasCenteredOnUser.current) {
          hasCenteredOnUser.current = true
          setViewport({
            center: { lat: next.lat, lng: next.lng },
            zoom: 15,
          })
        }
      },
      (err) => setGeoError(err.message),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  const pinSpecs: MapPinSpec[] = React.useMemo(() => {
    const now = new Date()
    return (pinsQuery.data ?? []).map((p) => ({
      id: p.id,
      position: { lat: p.lat, lng: p.lng },
      color: pinColorForAge(new Date(p.foundAt), now),
      title: `${formatCentral(new Date(p.foundAt))} — ${p.note.slice(0, 80)}`,
    }))
  }, [pinsQuery.data])

  function onPinHere() {
    if (currentLocation) {
      setPendingCoords(currentLocation)
      setSheetOpen(true)
      return
    }
    // Force a single-shot prompt if the watcher hasn't fired yet.
    setRequestingLocation(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
        }
        setCurrentLocation(coords)
        setPendingCoords(coords)
        setSheetOpen(true)
        setRequestingLocation(false)
      },
      (err) => {
        setGeoError(err.message)
        setRequestingLocation(false)
      },
      { enableHighAccuracy: true, timeout: 20_000 },
    )
  }

  return (
    <div className="home">
      <button
        type="button"
        className="primary pin-cta"
        onClick={onPinHere}
        disabled={requestingLocation}
      >
        {requestingLocation ? 'Getting your location…' : '📍 Pin this location'}
      </button>

      {geoError && (
        <p className="error" style={{ marginTop: '0.5rem' }}>
          {geoError}
        </p>
      )}

      <div className="map-wrap">
        <Map
          viewport={viewport}
          pins={pinSpecs}
          onViewportChange={setViewport}
          style={{ width: '100%', height: '100%' }}
        >
          {currentLocation && <div className="me-dot" aria-hidden="true" />}
        </Map>
      </div>

      <p className="muted legend">
        <span className="swatch" style={{ background: 'hsl(212,90%,40%)' }} /> this week
        <span className="swatch" style={{ background: 'hsl(212,55%,55%)' }} /> 1–2 wks
        <span className="swatch" style={{ background: 'hsl(212,35%,65%)' }} /> 2–3 wks
        <span className="swatch" style={{ background: 'hsl(212,20%,72%)' }} /> 3–4 wks
        <span className="swatch" style={{ background: '#6b7280' }} /> 1mo+
      </p>

      <PinBottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        coords={pendingCoords}
      />
    </div>
  )
}
