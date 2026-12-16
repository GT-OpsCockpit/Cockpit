import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { Public } from '../decorators/public.decorator';
import { brandFile } from './brand';

/** The header images of the pages a partner or a chauffeur opens from a link (no session there). */
@Controller('brand')
export class BrandController {
  @ApiExcludeEndpoint()
  @Public()
  @Get(':file')
  @Header('Cache-Control', 'public, max-age=86400')
  serve(@Param('file') file: string): StreamableFile {
    const found = brandFile(file);
    if (!found) throw new NotFoundException();
    return new StreamableFile(found.content, { type: found.contentType });
  }
}
