import { chauffeurPage } from './chauffeur-page.util';
import { BRAND, brandPageHeader } from '../common/mailer/brand';

describe('chauffeurPage', () => {
  const html = chauffeurPage(
    {
      ref: 'R-1',
      pickupTime: '17/12/2026 10:30',
      passenger: 'Olivia Smith',
      paxCount: 2,
      pickup: 'Nice Airport T2',
      dropoff: 'Cannes',
      vehicle: 'V-Class',
      instructions: null,
      done: ['TRANSMITTED', 'RECEIVED', 'ACCEPTED'],
    },
    'token',
  );

  it("opens with Cockpit's band, in its colours, the step button still green", () => {
    expect(html).toContain(brandPageHeader());
    expect(html).toContain(`.btn.maps{background:${BRAND.grey}}`);
    expect(html).toContain('background:#16a34a');
  });
});
