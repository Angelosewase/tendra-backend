import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { StorageService } from '../storage/storage.service';
import { File, FileDocument } from './schemas/file.schema';
import { CreateFileDto } from './dto/create-file.dto';
import { UpdateFileDto } from './dto/update-file.dto';
import { Readable } from 'stream';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @InjectModel(File.name) private fileModel: Model<FileDocument>,
    private storageService: StorageService,
  ) {}

  /**
   * Upload a file and create file record
   */
  async uploadFile(
    file: Express.Multer.File,
    createFileDto: CreateFileDto,
    userId: string,
  ): Promise<FileDocument> {
    try {
      const fileExtension = path.extname(file.originalname);
      const fileName = `${uuidv4()}${fileExtension}`;
      
      // Generate storage key: files/{tenderId}/{businessId}/{userId}/{fileName}
      const key = `files/${createFileDto.tenderId}/${createFileDto.businessId}/${userId}/${fileName}`;

      // Upload to R2
      await this.storageService.upload(key, file.buffer, {
        contentType: file.mimetype,
        metadata: {
          originalName: file.originalname,
          tenderId: createFileDto.tenderId,
          businessId: createFileDto.businessId,
          userId,
          ...createFileDto.metadata,
        },
      });

      // Create file record
      const fileRecord = new this.fileModel({
        fileName,
        originalName: file.originalname,
        key,
        mimeType: file.mimetype,
        size: file.size,
        tenderId: createFileDto.tenderId,
        userId,
        businessId: createFileDto.businessId,
        description: createFileDto.description,
        tags: createFileDto.tags || [],
        metadata: createFileDto.metadata,
        isTrashed: false,
        isActive: true,
      });

      const savedFile = await fileRecord.save();
      this.logger.log(`File uploaded: ${savedFile._id}`);

      return savedFile;
    } catch (error) {
      this.logger.error(`Failed to upload file: ${error.message}`, error.stack);
      throw new BadRequestException(`Upload failed: ${error.message}`);
    }
  }

  /**
   * Get file by ID with access control
   */
  async getFileById(fileId: string, userId: string): Promise<FileDocument> {
    const file = await this.fileModel.findById(fileId);

    if (!file) {
      throw new NotFoundException(`File with ID ${fileId} not found`);
    }

    // Check if user has access (owner or same business)
    if (file.userId !== userId) {
      // Could add business-level access check here
      throw new ForbiddenException('You do not have access to this file');
    }

    return file;
  }

  /**
   * List files with filters
   */
  async listFiles(
    userId: string,
    filters: {
      tenderId?: string;
      businessId?: string;
      includeTrashed?: boolean;
      onlyTrashed?: boolean;
      search?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{
    files: FileDocument[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    // Build query
    const query: any = { userId };

    if (filters.tenderId) {
      query.tenderId = filters.tenderId;
    }

    if (filters.businessId) {
      query.businessId = filters.businessId;
    }

    if (filters.onlyTrashed) {
      query.isTrashed = true;
    } else if (!filters.includeTrashed) {
      query.isTrashed = false;
    }

    if (filters.search) {
      query.$or = [
        { originalName: { $regex: filters.search, $options: 'i' } },
        { description: { $regex: filters.search, $options: 'i' } },
        { tags: { $in: [new RegExp(filters.search, 'i')] } },
      ];
    }

    const [files, total] = await Promise.all([
      this.fileModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.fileModel.countDocuments(query).exec(),
    ]);

    return {
      files,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Update file metadata
   */
  async updateFile(
    fileId: string,
    updateFileDto: UpdateFileDto,
    userId: string,
  ): Promise<FileDocument> {
    const file = await this.getFileById(fileId, userId);

    if (file.isTrashed) {
      throw new BadRequestException('Cannot update a trashed file');
    }

    Object.assign(file, updateFileDto);
    const updatedFile = await file.save();

    this.logger.log(`File updated: ${fileId}`);
    return updatedFile;
  }

  /**
   * Delete file (soft delete - move to trash)
   */
  async trashFile(fileId: string, userId: string): Promise<FileDocument> {
    const file = await this.getFileById(fileId, userId);

    if (file.isTrashed) {
      throw new BadRequestException('File is already trashed');
    }

    file.isTrashed = true;
    file.trashedAt = new Date();
    file.restoredAt = undefined;

    const trashedFile = await file.save();
    this.logger.log(`File trashed: ${fileId}`);

    return trashedFile;
  }

  /**
   * Restore file from trash
   */
  async restoreFile(fileId: string, userId: string): Promise<FileDocument> {
    const file = await this.getFileById(fileId, userId);

    if (!file.isTrashed) {
      throw new BadRequestException('File is not trashed');
    }

    file.isTrashed = false;
    file.restoredAt = new Date();
    file.trashedAt = undefined;

    const restoredFile = await file.save();
    this.logger.log(`File restored: ${fileId}`);

    return restoredFile;
  }

  /**
   * Permanently delete file
   */
  async deleteFile(fileId: string, userId: string): Promise<void> {
    const file = await this.getFileById(fileId, userId);

    // Delete from R2
    try {
      await this.storageService.delete(file.key);
    } catch (error) {
      this.logger.warn(`Failed to delete file from R2: ${file.key}`, error);
      // Continue with database deletion even if R2 deletion fails
    }

    // Delete from database
    await this.fileModel.findByIdAndDelete(fileId);
    this.logger.log(`File permanently deleted: ${fileId}`);
  }

  /**
   * Bulk trash files
   */
  async bulkTrash(fileIds: string[], userId: string): Promise<{
    success: number;
    failed: number;
    errors: string[];
  }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const fileId of fileIds) {
      try {
        await this.trashFile(fileId, userId);
        success++;
      } catch (error) {
        failed++;
        errors.push(`${fileId}: ${error.message}`);
      }
    }

    this.logger.log(`Bulk trash: ${success} succeeded, ${failed} failed`);
    return { success, failed, errors };
  }

  /**
   * Bulk restore files
   */
  async bulkRestore(fileIds: string[], userId: string): Promise<{
    success: number;
    failed: number;
    errors: string[];
  }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const fileId of fileIds) {
      try {
        await this.restoreFile(fileId, userId);
        success++;
      } catch (error) {
        failed++;
        errors.push(`${fileId}: ${error.message}`);
      }
    }

    this.logger.log(`Bulk restore: ${success} succeeded, ${failed} failed`);
    return { success, failed, errors };
  }

  /**
   * Bulk delete files
   */
  async bulkDelete(fileIds: string[], userId: string): Promise<{
    success: number;
    failed: number;
    errors: string[];
  }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const fileId of fileIds) {
      try {
        await this.deleteFile(fileId, userId);
        success++;
      } catch (error) {
        failed++;
        errors.push(`${fileId}: ${error.message}`);
      }
    }

    this.logger.log(`Bulk delete: ${success} succeeded, ${failed} failed`);
    return { success, failed, errors };
  }

  /**
   * Download file
   */
  async downloadFile(fileId: string, userId: string): Promise<Buffer> {
    const file = await this.getFileById(fileId, userId);

    if (file.isTrashed) {
      throw new BadRequestException('Cannot download a trashed file');
    }

    try {
      return await this.storageService.download(file.key);
    } catch (error) {
      this.logger.error(`Failed to download file: ${file.key}`, error.stack);
      throw new BadRequestException(`Download failed: ${error.message}`);
    }
  }

  /**
   * Get file stream
   */
  async getFileStream(fileId: string, userId: string): Promise<Readable> {
    const file = await this.getFileById(fileId, userId);

    if (file.isTrashed) {
      throw new BadRequestException('Cannot stream a trashed file');
    }

    try {
      return await this.storageService.getStream(file.key);
    } catch (error) {
      this.logger.error(`Failed to get file stream: ${file.key}`, error.stack);
      throw new BadRequestException(`Stream failed: ${error.message}`);
    }
  }

  /**
   * Generate presigned URL for download or other operations
   */
  async getPresignedUrl(
    fileId: string,
    userId: string,
    expiresIn: number = 3600,
    operation: 'GET' | 'PUT' | 'DELETE' | 'HEAD' = 'GET',
  ): Promise<string> {
    const file = await this.getFileById(fileId, userId);

    if (file.isTrashed && operation !== 'DELETE') {
      throw new BadRequestException('Cannot generate URL for a trashed file');
    }

    try {
      switch (operation) {
        case 'GET':
          return await this.storageService.getPresignedUrl(file.key, expiresIn);
        case 'PUT':
          return await this.storageService.getPresignedUploadUrl(
            file.key,
            expiresIn,
            file.mimeType,
          );
        case 'DELETE':
          return await this.storageService.getPresignedDeleteUrl(
            file.key,
            expiresIn,
          );
        case 'HEAD':
          return await this.storageService.getPresignedHeadUrl(
            file.key,
            expiresIn,
          );
        default:
          throw new BadRequestException(`Unsupported operation: ${operation}`);
      }
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned URL for file: ${file.key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned URL generation failed: ${error.message}`,
      );
    }
  }

  /**
   * Generate presigned URLs for multiple files
   */
  async getBulkPresignedUrls(
    fileIds: string[],
    userId: string,
    expiresIn: number = 3600,
    operation: 'GET' | 'PUT' | 'DELETE' | 'HEAD' = 'GET',
  ): Promise<Array<{ fileId: string; url: string; error?: string }>> {
    const results: Array<{ fileId: string; url: string; error?: string }> = [];

    for (const fileId of fileIds) {
      try {
        const url = await this.getPresignedUrl(
          fileId,
          userId,
          expiresIn,
          operation,
        );
        results.push({ fileId, url });
      } catch (error) {
        results.push({
          fileId,
          url: '',
          error: error.message || 'Failed to generate presigned URL',
        });
      }
    }

    return results;
  }

  /**
   * Generate presigned URL for upload
   */
  async getPresignedUploadUrl(
    tenderId: string,
    businessId: string,
    userId: string,
    fileName: string,
    contentType: string,
    expiresIn: number = 3600,
  ): Promise<{ url: string; key: string }> {
    const fileExtension = path.extname(fileName);
    const uniqueFileName = `${uuidv4()}${fileExtension}`;
    const key = `files/${tenderId}/${businessId}/${userId}/${uniqueFileName}`;

    try {
      const url = await this.storageService.getPresignedUploadUrl(
        key,
        expiresIn,
        contentType,
      );

      return { url, key };
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned upload URL: ${key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned upload URL generation failed: ${error.message}`,
      );
    }
  }
}

