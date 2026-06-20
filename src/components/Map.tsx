// Thin wrapper so the rest of the app imports `~/components/Map` and never
// touches the provider registry directly. Swap providers in lib/map/index.ts.
import { getMapProvider } from '~/lib/map'
import type { MapProps } from '~/lib/map'

export function Map(props: MapProps) {
  const { Map: Impl } = getMapProvider()
  return <Impl {...props} />
}
