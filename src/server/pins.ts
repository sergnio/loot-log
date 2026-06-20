import { createServerFn } from '@tanstack/react-start'
import { useSession } from '@tanstack/react-start/server'
import { desc } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db/client'
import { pins } from '~/db/schema'

// Reuse the same sealed-cookie session shape from auth.ts to gate writes.
async function requireAuth() {
  const password = process.env.SESSION_SECRET
  if (!password || password.length < 32) {
    throw new Error('SESSION_SECRET must be set.')
  }
  const session = await useSession<{ authed?: boolean }>({
    password,
    name: 'll-auth',
    maxAge: 60 * 60 * 24 * 30,
  })
  if (!session.data.authed) {
    throw new Error('Not authenticated.')
  }
}

const createPinSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().nullable().optional(),
  note: z.string().min(1).max(4000),
  address: z.string().max(500).nullable().optional(),
  // ISO 8601 UTC string from the client.
  foundAt: z.string().datetime(),
})

export const listPins = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAuth()
  const rows = await db.select().from(pins).orderBy(desc(pins.foundAt))
  return rows.map((r) => ({
    id: r.id,
    lat: r.lat,
    lng: r.lng,
    accuracy: r.accuracy,
    note: r.note,
    address: r.address,
    foundAt: r.foundAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }))
})

export type PinDTO = Awaited<ReturnType<typeof listPins>>[number]

export const createPin = createServerFn({ method: 'POST' })
  .validator((d: unknown) => createPinSchema.parse(d))
  .handler(async ({ data }) => {
    await requireAuth()
    const [row] = await db
      .insert(pins)
      .values({
        lat: data.lat,
        lng: data.lng,
        accuracy: data.accuracy ?? null,
        note: data.note,
        address: data.address ?? null,
        foundAt: new Date(data.foundAt),
      })
      .returning()
    return {
      id: row.id,
      lat: row.lat,
      lng: row.lng,
      accuracy: row.accuracy,
      note: row.note,
      address: row.address,
      foundAt: row.foundAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }
  })

const updatePinSchema = z.object({
  id: z.number().int(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  note: z.string().min(1).max(4000),
  address: z.string().max(500).nullable().optional(),
  foundAt: z.string().datetime(),
})

export const updatePin = createServerFn({ method: 'POST' })
  .validator((d: unknown) => updatePinSchema.parse(d))
  .handler(async ({ data }) => {
    await requireAuth()
    const { eq } = await import('drizzle-orm')
    const [row] = await db
      .update(pins)
      .set({
        lat: data.lat,
        lng: data.lng,
        note: data.note,
        address: data.address ?? null,
        foundAt: new Date(data.foundAt),
      })
      .where(eq(pins.id, data.id))
      .returning()
    if (!row) throw new Error('Pin not found.')
    return {
      id: row.id,
      lat: row.lat,
      lng: row.lng,
      accuracy: row.accuracy,
      note: row.note,
      address: row.address,
      foundAt: row.foundAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }
  })

export const deletePin = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data }) => {
    await requireAuth()
    const { eq } = await import('drizzle-orm')
    await db.delete(pins).where(eq(pins.id, data.id))
    return { ok: true as const }
  })
