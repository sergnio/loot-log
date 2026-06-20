import * as React from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createPin, deletePin, updatePin, type PinDTO } from '~/server/pins'
import {
  centralInputValueToUtc,
  utcToCentralInputValue,
} from '~/lib/time/central'
import { Map } from '~/components/Map'
import { pinColorForAge } from '~/lib/pin-color'
import type { MapPinSpec, MapViewport } from '~/lib/map'

type Mode =
  | {
      kind: 'create'
      coords: { lat: number; lng: number; accuracy: number | null } | null
    }
  | { kind: 'edit'; pin: PinDTO }

interface Props {
  open: boolean
  onClose: () => void
  mode: Mode | null
}

export function PinBottomSheet({ open, onClose, mode }: Props) {
  const qc = useQueryClient()

  // Local editable lat/lng — the mini-map drives this and the form reads it.
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(
    null,
  )
  const [accuracy, setAccuracy] = React.useState<number | null>(null)
  // Snapshot of when this opening happened (for default time).
  const defaultLocal = React.useMemo(() => {
    if (!open) return ''
    if (mode?.kind === 'edit') return utcToCentralInputValue(new Date(mode.pin.foundAt))
    return utcToCentralInputValue(new Date())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode?.kind])

  React.useEffect(() => {
    if (!open || !mode) return
    if (mode.kind === 'create') {
      setCoords(mode.coords ? { lat: mode.coords.lat, lng: mode.coords.lng } : null)
      setAccuracy(mode.coords?.accuracy ?? null)
    } else {
      setCoords({ lat: mode.pin.lat, lng: mode.pin.lng })
      setAccuracy(mode.pin.accuracy)
    }
  }, [open, mode])

  const createMut = useMutation({
    mutationFn: async (input: {
      note: string
      address: string
      whenLocal: string
    }) => {
      if (!coords) throw new Error('No coordinates')
      const foundAt = centralInputValueToUtc(input.whenLocal).toISOString()
      return createPin({
        data: {
          lat: coords.lat,
          lng: coords.lng,
          accuracy,
          note: input.note,
          address: input.address.trim() ? input.address.trim() : null,
          foundAt,
        },
      })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pins'] })
      onClose()
    },
  })

  const updateMut = useMutation({
    mutationFn: async (input: {
      note: string
      address: string
      whenLocal: string
    }) => {
      if (mode?.kind !== 'edit') throw new Error('Not in edit mode')
      if (!coords) throw new Error('No coordinates')
      const foundAt = centralInputValueToUtc(input.whenLocal).toISOString()
      return updatePin({
        data: {
          id: mode.pin.id,
          lat: coords.lat,
          lng: coords.lng,
          note: input.note,
          address: input.address.trim() ? input.address.trim() : null,
          foundAt,
        },
      })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pins'] })
      onClose()
    },
  })

  const deleteMut = useMutation({
    mutationFn: async () => {
      if (mode?.kind !== 'edit') throw new Error('Not in edit mode')
      return deletePin({ data: { id: mode.pin.id } })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pins'] })
      onClose()
    },
  })

  const initialNote = mode?.kind === 'edit' ? mode.pin.note : ''
  const initialAddress =
    mode?.kind === 'edit' ? mode.pin.address ?? '' : ''

  const form = useForm({
    defaultValues: {
      note: initialNote,
      address: initialAddress,
      whenLocal: defaultLocal,
    },
    onSubmit: async ({ value }) => {
      if (mode?.kind === 'edit') {
        await updateMut.mutateAsync(value)
      } else {
        await createMut.mutateAsync(value)
      }
    },
  })

  React.useEffect(() => {
    if (open) {
      form.reset({
        note: initialNote,
        address: initialAddress,
        whenLocal: defaultLocal,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode?.kind, (mode as any)?.pin?.id])

  const miniViewport: MapViewport | null = coords
    ? { center: coords, zoom: 16 }
    : null

  const miniPin: MapPinSpec[] = coords
    ? [
        {
          id: 'editing',
          position: coords,
          color:
            mode?.kind === 'edit'
              ? pinColorForAge(new Date(mode.pin.foundAt))
              : 'hsl(212, 90%, 40%)',
          draggable: true,
          onDragEnd: (next) => setCoords({ lat: next.lat, lng: next.lng }),
        },
      ]
    : []

  if (!open || !mode) return null

  const isEdit = mode.kind === 'edit'
  const submitting = createMut.isPending || updateMut.isPending
  const anyError =
    (createMut.error as Error | null) ??
    (updateMut.error as Error | null) ??
    (deleteMut.error as Error | null)

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet">
        <div className="sheet-handle" />
        <h2>{isEdit ? 'Edit pin' : 'What did you find here?'}</h2>
        {!coords && (
          <p className="muted">Waiting for your location…</p>
        )}

        {coords && miniViewport && (
          <div className="mini-map-wrap">
            <Map
              viewport={miniViewport}
              pins={miniPin}
              style={{ width: '100%', height: '100%' }}
            />
            <p className="muted mini-hint">
              Drag the pin to correct the location. (
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)})
            </p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            form.handleSubmit()
          }}
        >
          <form.Field
            name="note"
            validators={{
              onChange: ({ value }) =>
                value.trim().length === 0 ? 'Required' : undefined,
            }}
          >
            {(field) => (
              <label className="field">
                <span>What was here?</span>
                <textarea
                  rows={4}
                  autoFocus={!isEdit}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  placeholder="Describe what you found…"
                />
                {field.state.meta.errors[0] && (
                  <span className="error">
                    {String(field.state.meta.errors[0])}
                  </span>
                )}
              </label>
            )}
          </form.Field>

          <form.Field name="address">
            {(field) => (
              <label className="field">
                <span>Address (precise or approximate)</span>
                <input
                  type="text"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  placeholder="e.g. 123 Main St — or just 'behind the gas station'"
                />
              </label>
            )}
          </form.Field>

          <div className="latlng-row">
            <label className="field">
              <span>Latitude</span>
              <input
                type="number"
                step="0.00001"
                value={coords?.lat ?? ''}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  if (Number.isFinite(v) && coords) {
                    setCoords({ lat: v, lng: coords.lng })
                  }
                }}
              />
            </label>
            <label className="field">
              <span>Longitude</span>
              <input
                type="number"
                step="0.00001"
                value={coords?.lng ?? ''}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  if (Number.isFinite(v) && coords) {
                    setCoords({ lat: coords.lat, lng: v })
                  }
                }}
              />
            </label>
          </div>

          <form.Field name="whenLocal">
            {(field) => (
              <label className="field">
                <span>When (Central Time)</span>
                <input
                  type="datetime-local"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
              </label>
            )}
          </form.Field>

          {anyError && <p className="error">{anyError.message}</p>}

          <div className="sheet-actions">
            {isEdit && (
              <button
                type="button"
                className="danger"
                disabled={submitting || deleteMut.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      'Delete this pin? This cannot be undone.',
                    )
                  ) {
                    deleteMut.mutate()
                  }
                }}
              >
                {deleteMut.isPending ? 'Deleting…' : 'Delete'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={submitting || deleteMut.isPending}
              style={{ marginLeft: isEdit ? 'auto' : undefined }}
            >
              Cancel
            </button>
            <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
              {([canSubmit, isSubmitting]) => (
                <button
                  type="submit"
                  className="primary"
                  disabled={
                    !canSubmit ||
                    isSubmitting ||
                    !coords ||
                    deleteMut.isPending
                  }
                >
                  {isSubmitting
                    ? 'Saving…'
                    : isEdit
                      ? 'Save changes'
                      : 'Save pin'}
                </button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </div>
    </div>
  )
}
