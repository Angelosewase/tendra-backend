// src/business/dto/create-business.dto.ts
import {
  IsString,
  IsOptional,
  IsEmail,
  IsUrl,
  IsArray,
  ValidateNested,
  IsEnum,
  IsNumber,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DocumentType } from '../entities/business.entity';

class ContactDto {
  @ApiPropertyOptional({ example: '+250788123456' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'info@company.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '123 Main Street, Kigali, Rwanda' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 'https://company.com' })
  @IsOptional()
  @IsUrl()
  website?: string;
}

class FileMetaDto {
  @ApiProperty({ example: 'tax-clearance.pdf' })
  @IsString()
  filename: string;

  @ApiProperty({ example: 'businesses/123/1698765432_tax-clearance.pdf' })
  @IsString()
  key: string;

  @ApiProperty({ example: 'https://storage.service/files/tax-clearance.pdf' })
  @IsString()
  url: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional({ example: 24567, description: 'File size in bytes' })
  @IsOptional()
  @IsNumber()
  size?: number;

  @ApiPropertyOptional({ example: '2025-01-15T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  uploadedAt?: Date;

  @ApiPropertyOptional({ example: '2026-01-15T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: Date;

  @ApiPropertyOptional({
    enum: DocumentType,
    example: DocumentType.TAX,
  })
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;

  @ApiPropertyOptional({ example: 'Latest tax clearance certificate' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateBusinessDto {
  @ApiProperty({ example: 'ABC Construction Ltd' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'RC123456789' })
  @IsOptional()
  @IsString()
  registrationNumber?: string;

  @ApiPropertyOptional({ example: 'TIN-987654321' })
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiPropertyOptional({ example: 'Construction' })
  @IsOptional()
  @IsString()
  industry?: string;

  @ApiPropertyOptional({ example: 'A leading construction company in Rwanda' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: ContactDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ContactDto)
  contact?: ContactDto;

  @ApiPropertyOptional({ example: 'https://storage.service/files/logo.png' })
  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @ApiPropertyOptional({ type: [FileMetaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FileMetaDto)
  documents?: FileMetaDto[];
}
