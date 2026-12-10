import { IsString } from 'class-validator';

/** The subject and body the dispatcher reviewed (and may have edited) before sending. */
export class SendVipEmailDto {
  @IsString()
  subject: string;

  @IsString()
  body: string;
}
