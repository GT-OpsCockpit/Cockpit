import { chauffeurPage } from './chauffeur-page.util';
import { BRAND, brandPageHeader } from '../common/mailer/brand';

describe('chauffeurPage', () => {
  const view = {
    ref: 'R-1',
    pickupTime: '17/12/2026 10:30',
    passenger: 'Olivia Smith',
    paxCount: 2,
    pickup: 'Nice Airport T2',
    dropoff: 'Cannes',
    vehicle: 'V-Class',
    instructions: null,
    done: ['TRANSMITTED', 'RECEIVED', 'ACCEPTED'],
    travel: null,
  };
  const html = chauffeurPage(view, 'token');

  it("opens with Cockpit's band, in its colours, the step button still green", () => {
    expect(html).toContain(brandPageHeader());
    expect(html).toContain(`.btn.maps{background:${BRAND.grey}}`);
    expect(html).toContain('background:#16a34a');
  });

  it('shows the flight under the pickup time, escaped', () => {
    const page = chauffeurPage(
      {
        ...view,
        travel: {
          label: '✈ Departure · Private jet',
          main: 'Tail F-HXYZ · LBG',
          detail: 'FBO: <Dassault> Falcon',
        },
      },
      'token',
    );
    const time = page.indexOf('17/12/2026 10:30');
    const travel = page.indexOf('✈ Departure · Private jet');
    expect(time).toBeGreaterThan(-1);
    expect(travel).toBeGreaterThan(time);
    expect(travel).toBeLessThan(page.indexOf('Olivia Smith'));
    expect(page).toContain('Tail F-HXYZ · LBG');
    expect(page).toContain('FBO: &lt;Dassault&gt; Falcon');
  });

  it('shows no travel block for a trip without flight or train', () => {
    expect(html).not.toContain('class="travel"');
  });
});
