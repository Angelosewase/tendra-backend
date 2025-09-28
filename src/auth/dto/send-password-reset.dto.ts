import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class SendPasswordResetDto {
  @ApiProperty({
    description: 'Email address to receive the password reset OTP',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;
}
