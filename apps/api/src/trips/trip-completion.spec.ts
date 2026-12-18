import {
  isTripCompleted,
  nextSubcontractStep,
  subcontractCompletionBlocker,
  type TripForCompletion,
} from './trip-completion';

const trip = (over: Partial<TripForCompletion> = {}): TripForCompletion => ({
  subContractor: true,
  assignmentCancelled: false,
  partnerDeclinedAt: null,
  invoiced: false,
  steps: [{ step: 'TRANSMITTED' }],
  ...over,
});

describe('subcontractCompletionBlocker', () => {
  it('allows a sub-contracted trip that is Sent', () => {
    expect(subcontractCompletionBlocker(trip())).toBeNull();
  });

  it('allows a sub-contracted trip that is Confirmed', () => {
    const steps = [{ step: 'TRANSMITTED' }, { step: 'ACCEPTED' }];
    expect(subcontractCompletionBlocker(trip({ steps }))).toBeNull();
  });

  it('refuses a trip that is not sub-contracted', () => {
    expect(
      subcontractCompletionBlocker(trip({ subContractor: false })),
    ).toMatch(/sub-contracted/);
  });

  it('refuses a cancelled, declined or invoiced trip', () => {
    expect(
      subcontractCompletionBlocker(trip({ assignmentCancelled: true })),
    ).toMatch(/cancelled/);
    expect(
      subcontractCompletionBlocker(trip({ partnerDeclinedAt: new Date() })),
    ).toMatch(/declined/);
    expect(subcontractCompletionBlocker(trip({ invoiced: true }))).toMatch(
      /invoiced/,
    );
  });

  it('refuses a trip not yet sent, or already further along than Confirmed', () => {
    expect(subcontractCompletionBlocker(trip({ steps: [] }))).toMatch(
      /Sent or Confirmed/,
    );
    const onTheWay = [{ step: 'TRANSMITTED' }, { step: 'ENROUTE' }];
    expect(subcontractCompletionBlocker(trip({ steps: onTheWay }))).toMatch(
      /Sent or Confirmed/,
    );
  });
});

describe('isTripCompleted', () => {
  const base = { invoiced: false, steps: [{ step: 'TRANSMITTED' }] };

  it('is true once the trip is Done', () => {
    const steps = [{ step: 'TRANSMITTED' }, { step: 'DROPPED' }];
    expect(isTripCompleted({ ...base, steps })).toBe(true);
  });

  it('is true once the trip is invoiced', () => {
    expect(isTripCompleted({ ...base, invoiced: true })).toBe(true);
  });

  it('is false while the trip is still to be done', () => {
    expect(isTripCompleted(base)).toBe(false);
  });

  // R-CC1-26-29: a partner company's job "In position" past its pickup time
  // went to Invoicing. It is done when Completed, like any other.
  it('is false for a partner-company job in progress, past its pickup', () => {
    const job = {
      ...base,
      steps: [{ step: 'TRANSMITTED' }, { step: 'ARRIVED' }],
      directPartnerId: 'p1',
      partnerDeclinedAt: null,
      pickupAt: new Date(Date.now() - 3_600_000),
    };
    expect(isTripCompleted(job)).toBe(false);
  });
});

describe('nextSubcontractStep', () => {
  const job = (
    over: Partial<TripForCompletion & { partnerUpdatePending: boolean }> = {},
  ) => ({
    subContractor: true,
    assignmentCancelled: false,
    partnerDeclinedAt: null,
    invoiced: false,
    partnerUpdatePending: false,
    steps: [] as { step: string }[],
    ...over,
  });

  it('moves "Send ?" to Sent', () => {
    expect(nextSubcontractStep(job())).toBe('TRANSMITTED');
  });

  it('moves "Updated - Send ?" to Sent', () => {
    expect(nextSubcontractStep(job({ partnerUpdatePending: true }))).toBe(
      'TRANSMITTED',
    );
  });

  it('moves Sent to Confirmed', () => {
    expect(nextSubcontractStep(job({ steps: [{ step: 'TRANSMITTED' }] }))).toBe(
      'ACCEPTED',
    );
  });

  it('has nothing to record once Confirmed, nor for a trip that is not sub-contracted, declined or cancelled', () => {
    const confirmed = [{ step: 'TRANSMITTED' }, { step: 'ACCEPTED' }];
    expect(nextSubcontractStep(job({ steps: confirmed }))).toBeNull();
    expect(nextSubcontractStep(job({ subContractor: false }))).toBeNull();
    expect(
      nextSubcontractStep(job({ partnerDeclinedAt: new Date() })),
    ).toBeNull();
    expect(nextSubcontractStep(job({ assignmentCancelled: true }))).toBeNull();
  });
});
