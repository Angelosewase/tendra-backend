import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength, Matches, IsEmail } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    description: 'OTP token received via email',
    example: '123456',
    minLength: 6,
    maxLength: 6,
  })
  @IsString()
  @Matches(/^[0-9]{6}$/)
  token: string;

  @ApiProperty({
    description: 'New password to set',
    example: 'NewSecurePassword123',
    minLength: 6,
  })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({
    description: 'Email address associated with the OTP',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;
}
