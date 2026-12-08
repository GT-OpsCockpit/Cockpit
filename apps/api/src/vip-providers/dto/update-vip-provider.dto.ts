import { PartialType } from '@nestjs/swagger';
import { CreateVipProviderDto } from './create-vip-provider.dto';

// Same fields as creation, all optional: PUT only applies the keys present.
export class UpdateVipProviderDto extends PartialType(CreateVipProviderDto) {}
