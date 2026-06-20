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

## Self-hosting a PMTiles archive (Twin Cities metro)

The app defaults to the Protomaps public demo file. That's fine for dev, but it's a public demo bucket with no uptime guarantee. For anything you actually rely on, host your own. A Twin Cities cutout is ~50–150 MB and serves from a single static file with HTTP range requests — no tile server, no API key.

### 1. Build the .pmtiles file

The easiest path is the Protomaps web tool. It runs a bbox cutout from their planet build in the browser and hands you a download link:

1. Open <https://app.protomaps.com/dashboard> (free account, GitHub login).
2. Click **Make a map** → **Custom area**.
3. Draw a rectangle over the Twin Cities. A good bbox covering Minneapolis, St. Paul, and the first-ring suburbs:
   - **South-west corner**: `44.75, -93.55`
   - **North-east corner**: `45.15, -92.95`
4. Max zoom: **15** (street-level detail; bumps file size sharply if you go higher).
5. Click **Download**. You'll get `twin-cities.pmtiles` (~80–120 MB).

CLI alternative (no account, but downloads the full planet first — ~100 GB transfer, so only do this if you already have the planet file locally):

```sh
# install go-pmtiles: https://github.com/protomaps/go-pmtiles/releases
pmtiles extract https://build.protomaps.com/$(date +%Y%m%d).pmtiles twin-cities.pmtiles \
  --bbox=-93.55,44.75,-92.95,45.15 --maxzoom=15
```

### 2. Host it somewhere with HTTP range-request support

PMTiles works by issuing HTTP `Range:` requests against a single static file. Any plain object store works. Pick one:

- **Cloudflare R2** (recommended — free egress)
  1. Create a bucket, e.g. `loot-log-tiles`.
  2. Upload `twin-cities.pmtiles` via dashboard or `wrangler r2 object put loot-log-tiles/twin-cities.pmtiles --file twin-cities.pmtiles`.
  3. Connect a custom domain or enable the bucket's public r2.dev URL.
  4. Add a CORS rule allowing GET from your Netlify domain (and `http://localhost:3000` for dev). In R2 dashboard → bucket → Settings → CORS Policy:
     ```json
     [{
       "AllowedOrigins": ["http://localhost:3000", "https://YOUR-SITE.netlify.app"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["range", "if-match"],
       "ExposeHeaders": ["etag", "content-range", "content-length"],
       "MaxAgeSeconds": 3600
     }]
     ```
  5. Your URL is `https://<your-r2-domain>/twin-cities.pmtiles`.

- **Netlify static asset** (simplest, but counts against your Netlify bandwidth)
  1. Drop `twin-cities.pmtiles` into `public/` in this repo. (Re-add to `.gitignore` if you don't want it committed and rely on Netlify's CLI to upload separately.)
  2. After deploy it's at `https://YOUR-SITE.netlify.app/twin-cities.pmtiles`.
  3. Netlify serves with range support and permissive CORS by default — no extra config.

- **AWS S3** also works; same idea, set a CORS policy with the same headers.

### 3. Point the app at it

Add to `.env` (local) and to Netlify env vars (production):

```sh
VITE_PMTILES_URL=https://YOUR-HOST/twin-cities.pmtiles
```

This is a build-time `VITE_` var, so rebuild after changing (`pnpm dev` picks it up on restart; Netlify rebuilds on env-var change).

### 4. (Optional) Lock the map zoom to the area you covered

The Protomaps demo file covers the whole planet, so the map zooms freely. With a Twin Cities cutout, anything outside your bbox shows blank. To keep the map inside your data, add `maxBounds` to the MapLibre init in `src/lib/map/maplibre.tsx`:

```ts
const map = new maplibregl.Map({
  // …
  maxBounds: [[-93.55, 44.75], [-92.95, 45.15]], // [[swLng, swLat], [neLng, neLat]]
  minZoom: 9,
  maxZoom: 18,
})
```

