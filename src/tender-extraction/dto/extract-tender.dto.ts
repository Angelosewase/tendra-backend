import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional } from 'class-validator';
import type { TenderData } from '../interfaces/tender-data.interface';

export class ExtractTenderDto {
  @ApiProperty({
    description: 'Text content of the tender document',
    example: 'Tender document text content...',
  })
  @IsString()
  text: string;
}

export class ExtractTenderResponseDto {
  @ApiProperty({
    description: 'Extracted tender data',
    type: Object,
    additionalProperties: true,
  })
  data: TenderData;

  @ApiProperty({
    description: 'Confidence score or extraction metadata',
    required: false,
    type: Object,
    additionalProperties: true,
  })
  @IsOptional()
  metadata?: {
    confidence?: number;
    extractionDate?: string;
    model?: string;
  };
}

