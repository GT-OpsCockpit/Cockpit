import { Controller, Get } from '@nestjs/common';
import { DriverPositionsService } from './driver-positions.service';
import { LiveMapEntryEntity } from './dto/live-map.entity';

/** Drivers on a mission, for the dispatch Live map (signed-in staff). */
@Controller('live-map')
export class LiveMapController {
  constructor(private readonly positions: DriverPositionsService) {}

  @Get()
  list(): Promise<LiveMapEntryEntity[]> {
    return this.positions.liveMap();
  }
}
