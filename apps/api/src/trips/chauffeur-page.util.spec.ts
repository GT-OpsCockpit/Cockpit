import { POSITION_INTERVAL_MS } from '@cockpit/shared';
import { chauffeurPage, type ChauffeurView } from './chauffeur-page.util';
import { BRAND, brandPageHeader } from '../common/mailer/brand';

/** The JSON the page's script starts from. */
const pageData = (html: string) =>
  JSON.parse(/const D=(\{.*?\});let /.exec(html)![1]) as Record<
    string,
    unknown
  >;

describe('chauffeurPage', () => {
  const view: ChauffeurView = {
    ref: 'R-1',
    pickupTime: '17/12/2026 10:30',
    passenger: 'Olivia Smith',
    paxCount: 2,
    sticker: null,
    pickup: 'Nice Airport T2',
    dropoff: 'Cannes',
    vehicle: 'V-Class',
    instructions: null,
    done: ['TRANSMITTED', 'RECEIVED', 'ACCEPTED'],
    travel: null,
    cancelled: false,
  };
  const html = chauffeurPage(view, 'token');

  it("opens with Cockpit's band, in its colours, the step button still green", () => {
    expect(html).toContain(brandPageHeader());
    expect(html).toContain(`.btn.maps{background:${BRAND.grey}}`);
    expect(html).toContain('background:#16a34a');
  });

  // docs/feature-requests/event-sticker.md
  it('shows the sticker of an Event booking, escaped', () => {
    const page = chauffeurPage({ ...view, sticker: '<A12>' }, 'token');
    expect(page).toContain('<span>Sticker</span>&lt;A12&gt;');
    expect(html).not.toContain('Sticker');
  });

  it('shows the flight under the pickup time, escaped', () => {
    const page = chauffeurPage(
      {
        ...view,
        travel: {
          label: '✈ Departure · Private jet',
          main: 'LBG · Tail F-HXYZ',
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
    expect(page).toContain('LBG · Tail F-HXYZ');
    expect(page).toContain('FBO: &lt;Dassault&gt; Falcon');
  });

  it('shows no travel block for a trip without flight or train', () => {
    expect(html).not.toContain('#fbf6e8');
  });

  it('sends a position every 2 minutes at most, the same rate as the driver app', () => {
    expect(pageData(chauffeurPage(view, 't')).intervalMs).toBe(
      POSITION_INTERVAL_MS,
    );
  });

  it('sends the phone position with each step and only fields the API accepts', () => {
    const html = chauffeurPage(view, 't');
    expect(html).toContain("send('/step',{step:next.step,...pos})");
    expect(html).not.toContain('accuracy');
  });

  it('shows the error the API returns, which comes in its error field', () => {
    expect(chauffeurPage(view, 't')).toContain('j.error||j.message');
  });

  it('tells the chauffeur when the position is shared', () => {
    expect(chauffeurPage(view, 't')).toContain(
      'from 2 hours before pickup, once you have confirmed, until the job is completed',
    );
  });
});
