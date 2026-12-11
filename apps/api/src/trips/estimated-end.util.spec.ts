import {
  estimatedEndAt,
  estimateInputsChanged,
  isAirportArrival,
  needsTravelTime,
} from './estimated-end.util';

const MIN = 60_000;
const base = {
  pickupAt: new Date('2026-12-11T10:00:00Z'),
  service: 'TSF',
  hours: null,
  dropoffLocation: 'Monaco',
  pickupIata: null,
  flightNumber: null,
  tailNbr: null,
};

describe('estimatedEndAt', () => {
  it('adds the driving time and 15 min for a transfer, to an airport included', () => {
    expect(estimatedEndAt(base, 25)?.getTime()).toBe(
      base.pickupAt.getTime() + 40 * MIN,
    );
  });

  it('adds 45 min when the passenger is met off a commercial flight', () => {
    const trip = { ...base, pickupIata: 'NCE', flightNumber: 'AF7700' };
    expect(isAirportArrival(trip)).toBe(true);
    expect(estimatedEndAt(trip, 25)?.getTime()).toBe(
      base.pickupAt.getTime() + 70 * MIN,
    );
  });

  it('keeps 15 min for a private jet, met at the aircraft', () => {
    const trip = { ...base, pickupIata: 'NCE', tailNbr: 'F-HBFA' };
    expect(isAirportArrival(trip)).toBe(false);
    expect(estimatedEndAt(trip, 25)?.getTime()).toBe(
      base.pickupAt.getTime() + 40 * MIN,
    );
  });

  it('ends a disposal after its booked hours, without Google', () => {
    const trip = { ...base, service: 'ASD', hours: 4 };
    expect(needsTravelTime(trip)).toBe(false);
    expect(estimatedEndAt(trip, null)?.getTime()).toBe(
      base.pickupAt.getTime() + 240 * MIN,
    );
  });

  it('tells nothing without a drop-off or a driving time', () => {
    expect(estimatedEndAt({ ...base, dropoffLocation: null }, 25)).toBeNull();
    expect(estimatedEndAt(base, null)).toBeNull();
  });
});

describe('estimateInputsChanged', () => {
  const trip = { ...base, pickupLocation: 'Nice' };
  it('ignores an identical trip', () => {
    expect(estimateInputsChanged(trip, { ...trip })).toBe(false);
  });
  it.each([
    ['pickupAt', { pickupAt: new Date('2026-12-11T11:00:00Z') }],
    ['pickupLocation', { pickupLocation: 'Cannes' }],
    ['dropoffLocation', { dropoffLocation: 'Menton' }],
    ['flightNumber', { flightNumber: 'AF1' }],
  ])('spots a change of %s', (_f, change) => {
    expect(estimateInputsChanged(trip, { ...trip, ...change })).toBe(true);
  });
});
