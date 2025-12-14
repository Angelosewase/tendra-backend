import { IsArray, IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BulkTrashDto {
  @ApiProperty({ description: 'Array of file IDs to trash', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  fileIds: string[];
}

export class BulkRestoreDto {
  @ApiProperty({ description: 'Array of file IDs to restore', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  fileIds: string[];
}

export class BulkDeleteDto {
  @ApiProperty({ description: 'Array of file IDs to permanently delete', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  fileIds: string[];
}

export class ListFilesDto {
  @ApiPropertyOptional({ description: 'Filter by tender ID' })
  @IsString()
  @IsOptional()
  tenderId?: string;

  @ApiPropertyOptional({ description: 'Filter by business ID' })
  @IsString()
  @IsOptional()
  businessId?: string;

  @ApiPropertyOptional({ description: 'Include trashed files', default: false })
  @IsOptional()
  includeTrashed?: boolean;

  @ApiPropertyOptional({ description: 'Only show trashed files', default: false })
  @IsOptional()
  onlyTrashed?: boolean;

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20 })
  @IsOptional()
  limit?: number;

  @ApiPropertyOptional({ description: 'Search term for file name or description' })
  @IsString()
  @IsOptional()
  search?: string;
}

