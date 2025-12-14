import { IsString, IsNotEmpty, IsOptional, IsArray, IsNumber, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateFileDto {
  @ApiProperty({ description: 'Tender ID associated with the file' })
  @IsString()
  @IsNotEmpty()
  tenderId: string;

  @ApiProperty({ description: 'Business ID associated with the file' })
  @IsString()
  @IsNotEmpty()
  businessId: string;

  @ApiPropertyOptional({ description: 'File description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'File tags', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

