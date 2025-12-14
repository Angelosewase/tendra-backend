import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import type { Response } from 'express';
import { FilesService } from './files.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CreateFileDto } from './dto/create-file.dto';
import { UpdateFileDto } from './dto/update-file.dto';
import { BulkTrashDto, BulkRestoreDto, BulkDeleteDto, ListFilesDto } from './dto/bulk-operations.dto';
import { GetPresignedUrlDto, BulkPresignedUrlDto, PresignedUrlOperation } from './dto/presigned-url.dto';

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
@UseGuards(JwtAuthGuard)
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload')
  @ApiOperation({ summary: 'Upload a file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        tenderId: {
          type: 'string',
          description: 'Tender ID',
        },
        businessId: {
          type: 'string',
          description: 'Business ID',
        },
        description: {
          type: 'string',
          description: 'File description',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'File tags',
        },
      },
      required: ['file', 'tenderId', 'businessId'],
    },
  })
  @ApiResponse({ status: 201, description: 'File uploaded successfully' })
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    // Parse multipart form data
    const createFileDto: CreateFileDto = {
      tenderId: body.tenderId,
      businessId: body.businessId,
      description: body.description,
      tags: body.tags ? (Array.isArray(body.tags) ? body.tags : JSON.parse(body.tags)) : undefined,
      metadata: body.metadata ? (typeof body.metadata === 'string' ? JSON.parse(body.metadata) : body.metadata) : undefined,
    };

    return this.filesService.uploadFile(file, createFileDto, user._id.toString());
  }

  @Get()
  @ApiOperation({ summary: 'List files with filters' })
  @ApiResponse({ status: 200, description: 'Files retrieved successfully' })
  async listFiles(
    @Query() filters: ListFilesDto,
    @CurrentUser() user: any,
  ) {
    return this.filesService.listFiles(user._id.toString(), {
      tenderId: filters.tenderId,
      businessId: filters.businessId,
      includeTrashed: filters.includeTrashed,
      onlyTrashed: filters.onlyTrashed,
      search: filters.search,
      page: filters.page,
      limit: filters.limit,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get file by ID' })
  @ApiResponse({ status: 200, description: 'File retrieved successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async getFile(@Param('id') id: string, @CurrentUser() user: any) {
    return this.filesService.getFileById(id, user._id.toString());
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update file metadata' })
  @ApiResponse({ status: 200, description: 'File updated successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async updateFile(
    @Param('id') id: string,
    @Body() updateFileDto: UpdateFileDto,
    @CurrentUser() user: any,
  ) {
    return this.filesService.updateFile(id, updateFileDto, user._id.toString());
  }

  @Delete(':id/trash')
  @ApiOperation({ summary: 'Move file to trash (soft delete)' })
  @ApiResponse({ status: 200, description: 'File moved to trash successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async trashFile(@Param('id') id: string, @CurrentUser() user: any) {
    return this.filesService.trashFile(id, user._id.toString());
  }

  @Put(':id/restore')
  @ApiOperation({ summary: 'Restore file from trash' })
  @ApiResponse({ status: 200, description: 'File restored successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async restoreFile(@Param('id') id: string, @CurrentUser() user: any) {
    return this.filesService.restoreFile(id, user._id.toString());
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete file' })
  @ApiResponse({ status: 200, description: 'File deleted successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async deleteFile(@Param('id') id: string, @CurrentUser() user: any) {
    await this.filesService.deleteFile(id, user._id.toString());
    return { message: 'File deleted successfully' };
  }

  @Post('bulk/trash')
  @ApiOperation({ summary: 'Bulk trash files' })
  @ApiResponse({ status: 200, description: 'Bulk trash operation completed' })
  async bulkTrash(@Body() bulkTrashDto: BulkTrashDto, @CurrentUser() user: any) {
    return this.filesService.bulkTrash(bulkTrashDto.fileIds, user._id.toString());
  }

  @Post('bulk/restore')
  @ApiOperation({ summary: 'Bulk restore files' })
  @ApiResponse({ status: 200, description: 'Bulk restore operation completed' })
  async bulkRestore(@Body() bulkRestoreDto: BulkRestoreDto, @CurrentUser() user: any) {
    return this.filesService.bulkRestore(bulkRestoreDto.fileIds, user._id.toString());
  }

  @Post('bulk/delete')
  @ApiOperation({ summary: 'Bulk permanently delete files' })
  @ApiResponse({ status: 200, description: 'Bulk delete operation completed' })
  async bulkDelete(@Body() bulkDeleteDto: BulkDeleteDto, @CurrentUser() user: any) {
    return this.filesService.bulkDelete(bulkDeleteDto.fileIds, user._id.toString());
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download file' })
  @ApiResponse({ status: 200, description: 'File downloaded successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async downloadFile(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Res() res: Response,
  ) {
    const file = await this.filesService.getFileById(id, user._id.toString());
    const buffer = await this.filesService.downloadFile(id, user._id.toString());

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  }

  @Get(':id/stream')
  @ApiOperation({ summary: 'Stream file' })
  @ApiResponse({ status: 200, description: 'File streamed successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async streamFile(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Res() res: Response,
  ) {
    const file = await this.filesService.getFileById(id, user._id.toString());
    const stream = await this.filesService.getFileStream(id, user._id.toString());

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);

    stream.pipe(res);
  }

  @Post('presigned-url')
  @ApiOperation({ 
    summary: 'Generate presigned URL for file operations',
    description: 'Generate presigned URLs for GET (download), PUT (upload), DELETE, or HEAD operations'
  })
  @ApiResponse({ status: 200, description: 'Presigned URL generated successfully' })
  @ApiResponse({ status: 404, description: 'File not found' })
  async getPresignedUrl(
    @Body() getPresignedUrlDto: GetPresignedUrlDto,
    @CurrentUser() user: any,
  ) {
    const operation = getPresignedUrlDto.operation || PresignedUrlOperation.GET;
    const url = await this.filesService.getPresignedUrl(
      getPresignedUrlDto.fileId,
      user._id.toString(),
      getPresignedUrlDto.expiresIn,
      operation,
    );
    return { 
      url, 
      operation,
      expiresIn: getPresignedUrlDto.expiresIn || 3600,
      fileId: getPresignedUrlDto.fileId,
    };
  }

  @Post('presigned-urls/bulk')
  @ApiOperation({ 
    summary: 'Generate presigned URLs for multiple files',
    description: 'Bulk generate presigned URLs for multiple files with the same operation type'
  })
  @ApiResponse({ status: 200, description: 'Presigned URLs generated successfully' })
  async getBulkPresignedUrls(
    @Body() bulkPresignedUrlDto: BulkPresignedUrlDto,
    @CurrentUser() user: any,
  ) {
    const operation = bulkPresignedUrlDto.operation || PresignedUrlOperation.GET;
    const results = await this.filesService.getBulkPresignedUrls(
      bulkPresignedUrlDto.fileIds,
      user._id.toString(),
      bulkPresignedUrlDto.expiresIn,
      operation,
    );
    return {
      results,
      operation,
      expiresIn: bulkPresignedUrlDto.expiresIn || 3600,
      total: results.length,
      success: results.filter(r => !r.error).length,
      failed: results.filter(r => r.error).length,
    };
  }

  @Post('presigned-upload-url')
  @ApiOperation({ summary: 'Generate presigned URL for direct upload' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        tenderId: { type: 'string' },
        businessId: { type: 'string' },
        fileName: { type: 'string' },
        contentType: { type: 'string' },
        expiresIn: { type: 'number', default: 3600 },
      },
      required: ['tenderId', 'businessId', 'fileName', 'contentType'],
    },
  })
  @ApiResponse({ status: 200, description: 'Presigned upload URL generated successfully' })
  async getPresignedUploadUrl(
    @Body() body: {
      tenderId: string;
      businessId: string;
      fileName: string;
      contentType: string;
      expiresIn?: number;
    },
    @CurrentUser() user: any,
  ) {
    return this.filesService.getPresignedUploadUrl(
      body.tenderId,
      body.businessId,
      user._id.toString(),
      body.fileName,
      body.contentType,
      body.expiresIn,
    );
  }
}

