import { IsNotEmpty, IsString } from 'class-validator';
import { SendVipEmailDto } from './send-vip-email.dto';

/** The reviewed cancellation, and the VIP company it is for (its address is read from the directory). */
export class SendVipCancellationDto extends SendVipEmailDto {
  @IsString()
  @IsNotEmpty()
  providerId: string;
}
