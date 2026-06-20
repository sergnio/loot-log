import * as React from 'react'
import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createPin } from '~/server/pins'
import {
  centralInputValueToUtc,
  utcToCentralInputValue,
} from '~/lib/time/central'

interface Props {
  open: boolean
  onClose: () => void
  coords: { lat: number; lng: number; accuracy: number | null } | null
}

export function PinBottomSheet({ open, onClose, coords }: Props) {
  const qc = useQueryClient()
  const defaultLocal = React.useMemo(
    () => utcToCentralInputValue(new Date()),
    // Recompute each time the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open],
  )

  const mutation = useMutation({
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
          accuracy: coords.accuracy,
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

  const form = useForm({
    defaultValues: {
      note: '',
      address: '',
      whenLocal: defaultLocal,
    },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value)
    },
  })

  // Reset form whenever the sheet re-opens.
  React.useEffect(() => {
    if (open) {
      form.reset({ note: '', address: '', whenLocal: defaultLocal })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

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
        <h2>What did you find here?</h2>
        {!coords && (
          <p className="muted">Waiting for your location…</p>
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
                  autoFocus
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

          {mutation.isError && (
            <p className="error">
              {(mutation.error as Error).message}
            </p>
          )}

          <div className="sheet-actions">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
            >
              Cancel
            </button>
            <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
              {([canSubmit, isSubmitting]) => (
                <button
                  type="submit"
                  className="primary"
                  disabled={!canSubmit || isSubmitting || !coords}
                >
                  {isSubmitting ? 'Saving…' : 'Save pin'}
                </button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </div>
    </div>
  )
}
