import { IsString, IsNotEmpty, IsOptional, IsNumber, Min, Max, IsEnum, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum PresignedUrlOperation {
  GET = 'GET',
  PUT = 'PUT',
  DELETE = 'DELETE',
  HEAD = 'HEAD',
}

export class GetPresignedUrlDto {
  @ApiProperty({ description: 'File ID' })
  @IsString()
  @IsNotEmpty()
  fileId: string;

  @ApiPropertyOptional({ 
    description: 'Expiration time in seconds', 
    default: 3600, 
    minimum: 60, 
    maximum: 604800 
  })
  @IsNumber()
  @Min(60)
  @Max(604800) // 7 days max
  @IsOptional()
  expiresIn?: number;

  @ApiPropertyOptional({ 
    description: 'Operation type', 
    enum: PresignedUrlOperation,
    default: PresignedUrlOperation.GET 
  })
  @IsEnum(PresignedUrlOperation)
  @IsOptional()
  operation?: PresignedUrlOperation;
}

export class BulkPresignedUrlDto {
  @ApiProperty({ description: 'Array of file IDs', type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  fileIds: string[];

  @ApiPropertyOptional({ 
    description: 'Expiration time in seconds', 
    default: 3600, 
    minimum: 60, 
    maximum: 604800 
  })
  @IsNumber()
  @Min(60)
  @Max(604800)
  @IsOptional()
  expiresIn?: number;

  @ApiPropertyOptional({ 
    description: 'Operation type', 
    enum: PresignedUrlOperation,
    default: PresignedUrlOperation.GET 
  })
  @IsEnum(PresignedUrlOperation)
  @IsOptional()
  operation?: PresignedUrlOperation;
}
