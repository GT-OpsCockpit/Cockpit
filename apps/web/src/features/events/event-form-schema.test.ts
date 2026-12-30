import { describe, expect, it } from 'vitest'
import type { ClientEventEntity } from '@cockpit/shared/api'
import { eventFormSchema, eventToFormValues, toPlaceDtos } from './event-form-schema'

const place = { id: '', countryCode: 'FR', area: 'Nice', startDate: '2027-06-10', endDate: '2027-06-12' }
const errorsOf = (values: unknown) => {
  const parsed = eventFormSchema.safeParse(values)
  return parsed.success ? [] : parsed.error.issues.map((i) => i.path.join('.'))
}

describe('eventFormSchema', () => {
  it('blames the line and the field that is missing', () => {
    const second = { ...place, area: '', startDate: '' }
    expect(errorsOf({ name: 'Gala', clientRef: 'CC8', places: [place, second] })).toEqual(['places.1.area', 'places.1.startDate'])
  })

  it('refuses an end before its start, and accepts a single day', () => {
    expect(errorsOf({ name: 'Gala', clientRef: 'CC8', places: [{ ...place, endDate: '2027-06-09' }] })).toEqual(['places.0.endDate'])
    expect(errorsOf({ name: 'Gala', clientRef: 'CC8', places: [{ ...place, endDate: '2027-06-10' }] })).toEqual([])
  })

  it('needs a name and a client', () => {
    expect(errorsOf({ name: ' ', clientRef: '', places: [place] })).toEqual(['name', 'clientRef'])
  })
})

describe('toPlaceDtos', () => {
  it('keeps the id of a saved place, so what is linked to it stays, and sends none for a new one', () => {
    const saved = {
      name: 'Gala',
      client: { ref: 'CC8' },
      places: [{ ...place, id: 'p1', startDate: '2027-06-10T00:00:00.000Z', endDate: '2027-06-12T00:00:00.000Z' }],
    } as unknown as ClientEventEntity
    const values = eventToFormValues(saved)
    expect(toPlaceDtos({ ...values, places: [...values.places, place] })).toEqual([
      { ...place, id: 'p1' },
      { ...place, id: undefined },
    ])
  })
})
