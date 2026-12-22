import { PickType } from '@nestjs/swagger';
import { CompanyInfoEntity } from '../../company/dto/company-info.entity';

/**
 * What a quote's PDF prints of the company. The full sheet (its owner's details)
 * is behind `company:edit`, and a dispatcher makes quotes too.
 */
export class QuoteIssuerEntity extends PickType(CompanyInfoEntity, [
  'name',
  'legalName',
  'street1',
  'zipCode',
  'city',
  'countryCode',
  'vatNbr',
  'email',
] as const) {}
