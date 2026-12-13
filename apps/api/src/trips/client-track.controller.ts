import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { TripsService } from './trips.service';
import { ClientTrackEntity } from './dto/client-track.entity';

/**
 * The client tracking link emailed with the booking confirmation
 * (docs/feature-requests/client-email-confirmation.md). Public: the random
 * token in the URL is the only credential, unlike the guessable trip ref.
 */
@Controller('client-track')
export class ClientTrackController {
  constructor(private readonly tripsService: TripsService) {}

  @Public()
  @Get(':token')
  async get(@Param('token') token: string): Promise<ClientTrackEntity> {
    const view = await this.tripsService.clientTrackView(token);
    if (!view) throw new NotFoundException('This tracking link is not valid.');
    return view;
  }
}
