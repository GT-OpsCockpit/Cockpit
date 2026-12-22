import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { QuoteIssuerEntity } from './dto/quote-issuer.entity';
import { QuoteEntity } from './dto/quote.entity';
import { QuotesService } from './quotes.service';

@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Get()
  list(): Promise<QuoteEntity[]> {
    return this.quotesService.list();
  }

  @Get('issuer')
  issuer(): Promise<QuoteIssuerEntity> {
    return this.quotesService.issuer();
  }

  @Post()
  create(@Body() dto: CreateQuoteDto): Promise<QuoteEntity> {
    return this.quotesService.create(dto);
  }

  @Delete(':ref')
  delete(@Param('ref') ref: string): Promise<OkResponseEntity> {
    return this.quotesService.delete(ref);
  }
}
