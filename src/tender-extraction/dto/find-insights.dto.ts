import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray } from 'class-validator';

export class FindInsightsDto {
  @ApiPropertyOptional({
    description: 'Text content of the tender document (use this OR fileId)',
    example: 'Tender document text content...',
  })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional({
    description: 'ID of an already uploaded file (use this OR text)',
    example: '507f1f77bcf86cd799439011',
  })
  @IsOptional()
  @IsString()
  fileId?: string;

  @ApiPropertyOptional({
    description: 'Specific areas to focus insights on',
    example: ['budget', 'timeline', 'requirements', 'risks'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  focusAreas?: string[];
}

export interface TenderInsight {
  category: string;
  title: string;
  description: string;
  importance: 'critical' | 'high' | 'medium' | 'low';
  actionRequired?: boolean;
  deadline?: string;
  relatedSection?: string;
}

export interface InsightsResponse {
  insights: TenderInsight[];
  summary: string;
  keyDeadlines: Array<{
    event: string;
    date: string;
    daysRemaining?: number;
  }>;
  riskFactors: Array<{
    risk: string;
    severity: 'high' | 'medium' | 'low';
    mitigation?: string;
  }>;
  opportunities: Array<{
    opportunity: string;
    impact: 'high' | 'medium' | 'low';
  }>;
  metadata: {
    analysisDate: string;
    documentSource: 'text' | 'file' | 'uploaded';
    model?: string;
  };
}

export class FindInsightsResponseDto implements InsightsResponse {
  @ApiProperty({
    description: 'List of extracted insights',
    type: 'array',
  })
  insights: TenderInsight[];

  @ApiProperty({
    description: 'Executive summary of the tender',
    example: 'This tender is for a construction project worth $5M with a 6-month timeline...',
  })
  summary: string;

  @ApiProperty({
    description: 'Key deadlines extracted from the document',
    type: 'array',
  })
  keyDeadlines: Array<{
    event: string;
    date: string;
    daysRemaining?: number;
  }>;

  @ApiProperty({
    description: 'Identified risk factors',
    type: 'array',
  })
  riskFactors: Array<{
    risk: string;
    severity: 'high' | 'medium' | 'low';
    mitigation?: string;
  }>;

  @ApiProperty({
    description: 'Identified opportunities',
    type: 'array',
  })
  opportunities: Array<{
    opportunity: string;
    impact: 'high' | 'medium' | 'low';
  }>;

  @ApiProperty({
    description: 'Analysis metadata',
  })
  metadata: {
    analysisDate: string;
    documentSource: 'text' | 'file' | 'uploaded';
    model?: string;
  };
}

