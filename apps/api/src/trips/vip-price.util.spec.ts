import { vipRetailAmount, type VipRateForPrice } from './vip-price.util';

const RATE: VipRateForPrice = {
  airportIata: 'CDG',
  baseRate: 100,
  paxIncluded: 2,
  luggageIncluded: 3,
  extraPaxRate: 20,
  extraLuggageRate: 10,
  markUpPercent: 20,
  sameForDepartures: true,
  departureBaseRate: null,
  departurePaxIncluded: null,
  departureLuggageIncluded: null,
  departureExtraPaxRate: null,
  departureExtraLuggageRate: null,
  departureMarkUpPercent: null,
};

describe('vipRetailAmount', () => {
  it('is the base rate with its mark-up, rounded up to a multiple of 5', () => {
    expect(vipRetailAmount(RATE, 'Arrival', 2, 3)).toBe(125); // 100 / 0.8
  });

  it('adds each passenger and bag beyond the included ones', () => {
    // 100 + 1 pax x 20 + 2 bags x 10 = 140 -> 140 / 0.8 = 175
    expect(vipRetailAmount(RATE, 'Arrival', 3, 5)).toBe(175);
  });

  it('uses the same grid for a departure when it is the same', () => {
    expect(vipRetailAmount(RATE, 'Departure', 2, 3)).toBe(125);
  });

  it('uses the departures grid when it differs', () => {
    const rate = {
      ...RATE,
      sameForDepartures: false,
      departureBaseRate: 160,
      departurePaxIncluded: 1,
      departureLuggageIncluded: 1,
      departureExtraPaxRate: 30,
      departureExtraLuggageRate: 5,
      departureMarkUpPercent: 20,
    };
    // 160 + 1 x 30 + 2 x 5 = 200 -> 200 / 0.8 = 250
    expect(vipRetailAmount(rate, 'Departure', 2, 3)).toBe(250);
    expect(vipRetailAmount(rate, 'Arrival', 2, 3)).toBe(125);
  });
});
