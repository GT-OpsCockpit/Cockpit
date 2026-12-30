import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { todayUtcMidnight } from '../business/assignability';

/** Everything the "Link to an Event" popup submits, plus the record's own location. */
export interface EventLinkInput {
  /** The record's own Country — what the popup shows read-only as "Country". */
  recordCountryCode?: string | null;
  /** The record's own Area — what the popup shows read-only as "Area". */
  recordArea?: string | null;
  eventCountry?: string;
  eventArea?: string;
  eventRef?: string;
}

/** Case- and whitespace-insensitive, the way the legacy compared areas (locAreaKey). */
function sameArea(a: string | null | undefined, b: string | null | undefined) {
  return (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
}

/**
 * Shared "Link to an Event" validation for drivers and fleet vehicles
 * (eventsOnly=true). Ported from the legacy's openEventLinkModal
 * (common.js:3034) and validateEventLinkFields.
 *
 * The popup never let the operator pick a location: it read the record's own
 * Country/Area, showed them greyed out, and offered only the events
 * matching them — so the three rules below are what that UI *was*. They live
 * here rather than in the browser because the Events picker is paginated:
 * filtering its page client-side would hide a mismatched event without
 * preventing the link (see docs/LEGACY_PARITY_AUDIT.md §4.3).
 */
@Injectable()
export class EventLinkService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveEventPlaceId(input: EventLinkInput): Promise<string> {
    const { eventCountry, eventArea, eventRef } = input;
    if (!eventCountry || !eventArea?.trim() || !eventRef) {
      throw new BadRequestException(
        'Country, Area and Event are required (via the Events popup)',
      );
    }

    // 1. The location submitted is the record's own, not a second choice.
    if (
      input.recordCountryCode !== eventCountry ||
      !sameArea(input.recordArea, eventArea)
    ) {
      throw new BadRequestException(
        "The Event's Country and Area must be this record's own Country and Area — set them first, then link an Event happening there.",
      );
    }

    const event = await this.prisma.clientEvent.findUnique({
      where: { ref: eventRef },
      include: { places: { orderBy: { startDate: 'asc' } } },
    });
    if (!event) {
      throw new BadRequestException(
        'The linked Event was not found (choose one from the Events popup)',
      );
    }

    // 2. It has to be happening where the record is…
    const here = event.places.filter(
      (p) => p.countryCode === eventCountry && sameArea(p.area, eventArea),
    );
    if (here.length === 0) {
      throw new BadRequestException(
        `Event "${event.name}" happens in ${event.places.map((p) => `${p.countryCode} / ${p.area}`).join(', ')}, not in ${eventCountry} / ${eventArea}.`,
      );
    }

    // 3. …and not to be over there: there is no point scoping a driver to that.
    const place = here.find((p) => p.endDate >= todayUtcMidnight());
    if (!place) {
      throw new BadRequestException(
        `Event "${event.name}" has already ended there — link an upcoming one.`,
      );
    }

    return place.id;
  }
}
