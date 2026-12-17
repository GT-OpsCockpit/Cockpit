import { travelInfo, type TripForTravelInfo } from './travel-info.util';

const none: TripForTravelInfo = {
  pickupIata: null,
  dropoffIata: null,
  flightNumber: null,
  tailNbr: null,
  fboAddress: null,
  trainNumber: null,
  trainObservation: null,
};

describe('travelInfo', () => {
  it('is null for a trip with no airport and no train', () => {
    expect(travelInfo(none)).toBeNull();
  });

  it('reads a pickup at an airport as an arrival on a commercial flight', () => {
    expect(
      travelInfo({ ...none, pickupIata: 'cdg', flightNumber: 'AF 1234' }),
    ).toEqual({
      label: '✈ Arrival · Flight',
      main: 'AF 1234 · CDG',
      detail: null,
    });
  });

  it('reads a drop-off at an airport as a departure, with the tail and FBO of a private jet', () => {
    expect(
      travelInfo({
        ...none,
        dropoffIata: 'LBG',
        tailNbr: 'F-HXYZ',
        fboAddress: 'Dassault Falcon Service, Le Bourget',
      }),
    ).toEqual({
      label: '✈ Departure · Private jet',
      main: 'Tail F-HXYZ · LBG',
      detail: 'FBO: Dassault Falcon Service, Le Bourget',
    });
  });

  it('counts an airport-to-airport trip as an arrival', () => {
    expect(
      travelInfo({ ...none, pickupIata: 'CDG', dropoffIata: 'ORY' })?.label,
    ).toBe('✈ Arrival · Flight');
  });

  it('gives no direction when no airport code is known', () => {
    expect(travelInfo({ ...none, flightNumber: 'AF 1234' })).toEqual({
      label: '✈ Flight',
      main: 'AF 1234',
      detail: null,
    });
  });

  it('shows the airport alone when no flight or tail is on file yet', () => {
    expect(travelInfo({ ...none, pickupIata: 'CDG' })).toEqual({
      label: '✈ Arrival · Flight',
      main: 'CDG',
      detail: null,
    });
  });

  it('reads a train as an arrival, with its remark', () => {
    expect(
      travelInfo({
        ...none,
        trainNumber: 'TGV 6201',
        trainObservation: 'Coach 12',
      }),
    ).toEqual({
      label: '🚆 Arrival · Train',
      main: 'TGV 6201',
      detail: 'Coach 12',
    });
  });

  it('shows the train remark alone when there is no train number', () => {
    expect(travelInfo({ ...none, trainObservation: 'Coach 12' })).toEqual({
      label: '🚆 Arrival · Train',
      main: 'Coach 12',
      detail: null,
    });
  });

  it('ignores blank fields', () => {
    expect(
      travelInfo({ ...none, flightNumber: '  ', trainNumber: ' ' }),
    ).toBeNull();
  });
});
