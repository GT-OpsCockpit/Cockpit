interface DatedEvent {
  places: { startDate: Date | string; endDate: Date | string }[];
}

export type EventStatus = 'UPCOMING' | 'ONGOING' | 'TO_VALIDATE' | 'VALIDATED';

export function eventDates(event: DatedEvent): { start: string; end: string };

export function eventStatus(
  event: DatedEvent & { validatedAt?: Date | string | null },
  today: string,
): EventStatus;
