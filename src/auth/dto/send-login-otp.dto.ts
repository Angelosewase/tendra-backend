import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class SendLoginOtpDto {
  @ApiProperty({
    description: 'Email address to receive the sign-in OTP',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;
}
