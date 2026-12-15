export const MISSION_LEAD_MS: number;
export const MISSION_MAX_AFTER_PICKUP_MS: number;
export const POSITION_INTERVAL_MS: number;
export const POSITION_ALERT_MS: number;
export const TRAIL_RETENTION_MS: number;

export function missionWindow(pickupAt: Date | string): { from: Date; until: Date };

export function isOnMission(
  trip: { steps: { step: string }[]; pickupAt: Date | string; assignmentCancelled: boolean },
  now: Date,
): boolean;

export type PositionAlert = 'OK' | 'STALE' | 'OFF' | 'LINK';

export function positionAlert(
  input: {
    mode: 'APP' | 'LINK';
    last: { at: Date | string; locationOff: boolean } | null;
    missionStart: Date | string;
  },
  now: Date,
): PositionAlert;
