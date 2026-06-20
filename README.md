# Loot Log

Pin places. Remember what you found there. Same TanStack Start + Drizzle + libsql stack as `receipt-scanner`, with the map provider swapped behind a tiny registry so MapLibre can be replaced (Google, Mapbox, etc.) without touching the rest of the app.

## Architecture: pluggable map

```
src/lib/map/
  types.ts       contract every provider must satisfy (MapProvider, MapPinSpec, MapProps)
  maplibre.tsx   MapLibre + PMTiles implementation
  index.ts       registry — flip VITE_MAP_PROVIDER to swap
src/components/Map.tsx   thin wrapper. The rest of the app imports THIS, never a provider.
```

To add Google Maps later: write `src/lib/map/google.tsx` exporting a `MapProvider`, add one line to `src/lib/map/index.ts`, set `VITE_MAP_PROVIDER=google`. No callers change. Same idea as `lib/scanner/` in receipt-scanner.

## Setup

```sh
pnpm install
```

Create a `.env`:

```sh
SESSION_SECRET=<at least 32 random chars>
APP_PASSWORD=<your shared password>
DATABASE_URL=file:local.db                       # or libsql://... for Turso
# DATABASE_AUTH_TOKEN=...                        # only for Turso

# Optional: host your own PMTiles archive. Defaults to the Protomaps demo file.
# VITE_PMTILES_URL=https://your-bucket/world.pmtiles
# VITE_MAP_PROVIDER=maplibre
```

Migrate the DB and run:

```sh
pnpm db:push    # creates the pins table
pnpm dev
```

Open <http://localhost:3000>, sign in with `APP_PASSWORD`, allow location, hit **Pin this location**.

## Time

All `foundAt` values are stored as UTC. The UI displays and edits them as America/Chicago (Central), and DST is handled via the IANA tz database in `src/lib/time/central.ts`.

## Pin colors

Age ramp lives in `src/lib/pin-color.ts`:

| Age          | Color                  |
| ------------ | ---------------------- |
| < 1 week     | `hsl(212, 90%, 40%)`   |
| 1–2 weeks    | `hsl(212, 55%, 55%)`   |
| 2–3 weeks    | `hsl(212, 35%, 65%)`   |
| 3–4 weeks    | `hsl(212, 20%, 72%)`   |
| 1 month+     | `#6b7280`              |
