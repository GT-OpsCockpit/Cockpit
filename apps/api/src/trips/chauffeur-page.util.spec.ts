import { POSITION_INTERVAL_MS } from '@cockpit/shared';
import { chauffeurPage, type ChauffeurView } from './chauffeur-page.util';

const view: ChauffeurView = {
  ref: 'R-CC1-26-1',
  pickupTime: '15/12/2026 at 10:34 (local time)',
  passenger: 'Olivia Smith',
  paxCount: 2,
  pickup: 'Nice Airport',
  dropoff: 'Monaco',
  vehicle: 'Business',
  instructions: null,
  done: [],
  cancelled: false,
};

/** The JSON the page's script starts from. */
const pageData = (html: string) =>
  JSON.parse(/const D=(\{.*?\});let /.exec(html)![1]) as Record<
    string,
    unknown
  >;

describe('chauffeurPage (partner chauffeur link)', () => {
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
