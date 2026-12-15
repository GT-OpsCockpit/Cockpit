/**
 * When a driver is "on a mission" and their position is tracked, and how the
 * dispatch Live map judges the last position — see
 * docs/feature-requests/driver-gps-tracking.md. Shared because the API
 * decides what it stores with it and lists on the Live map, and the same
 * window is sent to the driver app so it knows when to start and stop.
 *
 * Plain JS (not .ts) for the same reason as validation/email.js.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Tracking starts this long before pickup (Julien, 2026-12-15: accepted + 2 h). */
export const MISSION_LEAD_MS = 2 * HOUR;
/** A mission never completed stops being tracked this long after pickup. */
export const MISSION_MAX_AFTER_PICKUP_MS = 12 * HOUR;
/** The app (and the partner page) send at most one position this often. */
export const POSITION_INTERVAL_MS = 2 * MINUTE;
/** An app driver with no position for this long shows orange on the Live map. */
export const POSITION_ALERT_MS = 10 * MINUTE;
/** The trail (not the step points) is deleted after this long. */
export const TRAIL_RETENTION_MS = 30 * 24 * HOUR;

/** The time span in which a trip picked up at `pickupAt` may be tracked. */
export function missionWindow(pickupAt) {
  const pickup = new Date(pickupAt).getTime();
  return {
    from: new Date(pickup - MISSION_LEAD_MS),
    until: new Date(pickup + MISSION_MAX_AFTER_PICKUP_MS),
  };
}

/** Accepted, not completed nor cancelled, and inside its mission window. */
export function isOnMission(trip, now) {
  if (trip.assignmentCancelled) return false;
  const steps = new Set(trip.steps.map((s) => s.step));
  if (!steps.has('ACCEPTED') || steps.has('DROPPED')) return false;
  const { from, until } = missionWindow(trip.pickupAt);
  const t = now.getTime();
  return t >= from.getTime() && t <= until.getTime();
}

/**
 * How the Live map shows a driver on a mission: OK, STALE (orange, no
 * position for 10 min, counted from the mission start when none came), OFF
 * (red, the phone reported location off), LINK (partner chauffeur page:
 * grey, never an alert, as it only sends while open on screen).
 */
export function positionAlert({ mode, last, missionStart }, now) {
  if (mode === 'LINK') return 'LINK';
  if (last?.locationOff) return 'OFF';
  const since = last ? new Date(last.at) : new Date(missionStart);
  return now.getTime() - since.getTime() > POSITION_ALERT_MS ? 'STALE' : 'OK';
}
