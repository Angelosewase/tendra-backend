import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl?: string;
}

export interface UploadOptions {
  contentType?: string;
  metadata?: Record<string, string>;
  cacheControl?: string;
  contentDisposition?: string;
}

export interface UploadResult {
  key: string;
  url: string;
  size?: number;
  etag?: string;
}

export interface FileInfo {
  key: string;
  size: number;
  lastModified: Date;
  etag: string;
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface ListOptions {
  prefix?: string;
  maxKeys?: number;
  continuationToken?: string;
}

export interface ListResult {
  files: FileInfo[];
  continuationToken?: string;
  isTruncated: boolean;
  totalCount: number;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl?: string;

  constructor(config: R2Config) {
    const endpoint = `https://${config.accountId}.r2.cloudflarestorage.com`;

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    this.bucketName = config.bucketName;
    this.publicUrl = config.publicUrl;

    this.logger.log(
      `R2 Storage Service initialized for bucket: ${this.bucketName}`,
    );
  }

  /**
   * Upload a file to R2 storage
   */
  async upload(
    key: string,
    body: Buffer | Readable | string,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: options?.contentType || 'application/octet-stream',
        Metadata: options?.metadata,
        CacheControl: options?.cacheControl,
        ContentDisposition: options?.contentDisposition,
      });

      const response = await this.s3Client.send(command);

      const size = Buffer.isBuffer(body) ? body.length : undefined;

      this.logger.log(`File uploaded successfully: ${key}`);

      return {
        key,
        url: this.getPublicUrl(key),
        size,
        etag: response.ETag,
      };
    } catch (error) {
      this.logger.error(`Failed to upload file: ${key}`, error.stack);
      throw new BadRequestException(`Upload failed: ${error.message}`);
    }
  }

  /**
   * Upload large files using multipart upload
   */
  async uploadLarge(
    key: string,
    buffer: Buffer,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    const partSize = 5 * 1024 * 1024; // 5MB parts
    const parts: { ETag: string; PartNumber: number }[] = [];

    try {
      // Initiate multipart upload
      const multipartUpload = await this.s3Client.send(
        new CreateMultipartUploadCommand({
          Bucket: this.bucketName,
          Key: key,
          ContentType: options?.contentType,
          Metadata: options?.metadata,
        }),
      );

      const uploadId = multipartUpload.UploadId;
      const numParts = Math.ceil(buffer.length / partSize);

      // Upload parts
      for (let i = 0; i < numParts; i++) {
        const start = i * partSize;
        const end = Math.min(start + partSize, buffer.length);
        const partBuffer = buffer.slice(start, end);

        const uploadPartResponse = await this.s3Client.send(
          new UploadPartCommand({
            Bucket: this.bucketName,
            Key: key,
            UploadId: uploadId,
            PartNumber: i + 1,
            Body: partBuffer,
          }),
        );

        parts.push({
          ETag: uploadPartResponse.ETag!,
          PartNumber: i + 1,
        });

        this.logger.debug(`Uploaded part ${i + 1}/${numParts} for ${key}`);
      }

      // Complete multipart upload
      const completeResponse = await this.s3Client.send(
        new CompleteMultipartUploadCommand({
          Bucket: this.bucketName,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts },
        }),
      );

      this.logger.log(`Large file uploaded successfully: ${key}`);

      return {
        key,
        url: this.getPublicUrl(key),
        size: buffer.length,
        etag: completeResponse.ETag,
      };
    } catch (error) {
      this.logger.error(`Failed to upload large file: ${key}`, error.stack);
      throw new BadRequestException(`Large upload failed: ${error.message}`);
    }
  }

  /**
   * Download a file from R2 storage
   */
  async download(key: string): Promise<Buffer> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);
      const stream = response.Body as Readable;

      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }

      this.logger.log(`File downloaded successfully: ${key}`);
      return Buffer.concat(chunks);
    } catch (error) {
      if (error.name === 'NoSuchKey') {
        throw new NotFoundException(`File not found: ${key}`);
      }
      this.logger.error(`Failed to download file: ${key}`, error.stack);
      throw new BadRequestException(`Download failed: ${error.message}`);
    }
  }

  /**
   * Get a readable stream for a file
   */
  async getStream(key: string): Promise<Readable> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);
      return response.Body as Readable;
    } catch (error) {
      if (error.name === 'NoSuchKey') {
        throw new NotFoundException(`File not found: ${key}`);
      }
      throw new BadRequestException(`Failed to get stream: ${error.message}`);
    }
  }

  /**
   * Delete a file from R2 storage
   */
  async delete(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      this.logger.log(`File deleted successfully: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to delete file: ${key}`, error.stack);
      throw new BadRequestException(`Delete failed: ${error.message}`);
    }
  }

  /**
   * Delete multiple files from R2 storage
   */
  async deleteMultiple(keys: string[]): Promise<void> {
    try {
      const command = new DeleteObjectsCommand({
        Bucket: this.bucketName,
        Delete: {
          Objects: keys.map((key) => ({ Key: key })),
        },
      });

      const response = await this.s3Client.send(command);

      if (response.Errors && response.Errors.length > 0) {
        this.logger.warn(`Some files failed to delete:`, response.Errors);
      }

      this.logger.log(`Deleted ${keys.length} files successfully`);
    } catch (error) {
      this.logger.error(`Failed to delete multiple files`, error.stack);
      throw new BadRequestException(`Bulk delete failed: ${error.message}`);
    }
  }

  /**
   * Check if a file exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      return true;
    } catch (error) {
      if (error.name === 'NotFound') {
        return false;
      }
      throw new BadRequestException(
        `Failed to check existence: ${error.message}`,
      );
    }
  }

  /**
   * Get file metadata
   */
  async getMetadata(key: string): Promise<FileInfo> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const response = await this.s3Client.send(command);

      return {
        key,
        size: response.ContentLength || 0,
        lastModified: response.LastModified || new Date(),
        etag: response.ETag || '',
        contentType: response.ContentType,
        metadata: response.Metadata,
      };
    } catch (error) {
      if (error.name === 'NotFound') {
        throw new NotFoundException(`File not found: ${key}`);
      }
      throw new BadRequestException(`Failed to get metadata: ${error.message}`);
    }
  }

  /**
   * List files in the bucket
   */
  async list(options?: ListOptions): Promise<ListResult> {
    try {
      const command = new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: options?.prefix,
        MaxKeys: options?.maxKeys || 1000,
        ContinuationToken: options?.continuationToken,
      });

      const response = await this.s3Client.send(command);

      const files: FileInfo[] = (response.Contents || []).map((item) => ({
        key: item.Key!,
        size: item.Size || 0,
        lastModified: item.LastModified || new Date(),
        etag: item.ETag || '',
      }));

      return {
        files,
        continuationToken: response.NextContinuationToken,
        isTruncated: response.IsTruncated || false,
        totalCount: response.KeyCount || 0,
      };
    } catch (error) {
      this.logger.error('Failed to list files', error.stack);
      throw new BadRequestException(`List failed: ${error.message}`);
    }
  }

  /**
   * Copy a file within the bucket
   */
  async copy(sourceKey: string, destinationKey: string): Promise<UploadResult> {
    try {
      const command = new CopyObjectCommand({
        Bucket: this.bucketName,
        CopySource: `${this.bucketName}/${sourceKey}`,
        Key: destinationKey,
      });

      const response = await this.s3Client.send(command);

      this.logger.log(`File copied from ${sourceKey} to ${destinationKey}`);

      return {
        key: destinationKey,
        url: this.getPublicUrl(destinationKey),
        etag: response.CopyObjectResult?.ETag,
      };
    } catch (error) {
      this.logger.error(
        `Failed to copy file from ${sourceKey} to ${destinationKey}`,
        error.stack,
      );
      throw new BadRequestException(`Copy failed: ${error.message}`);
    }
  }

  /**
   * Move a file (copy then delete)
   */
  async move(sourceKey: string, destinationKey: string): Promise<UploadResult> {
    try {
      const result = await this.copy(sourceKey, destinationKey);
      await this.delete(sourceKey);

      this.logger.log(`File moved from ${sourceKey} to ${destinationKey}`);
      return result;
    } catch (error) {
      this.logger.error(
        `Failed to move file from ${sourceKey} to ${destinationKey}`,
        error.stack,
      );
      throw new BadRequestException(`Move failed: ${error.message}`);
    }
  }

  /**
   * Generate a presigned URL for temporary access
   */
  async getPresignedUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const url = await getSignedUrl(this.s3Client, command, { expiresIn });
      this.logger.log(
        `Generated presigned URL for ${key}, expires in ${expiresIn}s`,
      );

      return url;
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned URL for ${key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned URL generation failed: ${error.message}`,
      );
    }
  }

  /**
   * Generate a presigned URL for uploading
   */
  async getPresignedUploadUrl(
    key: string,
    expiresIn: number = 3600,
    contentType?: string,
  ): Promise<string> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        ContentType: contentType,
      });

      const url = await getSignedUrl(this.s3Client, command, { expiresIn });
      this.logger.log(
        `Generated presigned upload URL for ${key}, expires in ${expiresIn}s`,
      );

      return url;
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned upload URL for ${key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned upload URL generation failed: ${error.message}`,
      );
    }
  }

  /**
   * Generate a presigned URL for deleting an object
   */
  async getPresignedDeleteUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const url = await getSignedUrl(this.s3Client, command, { expiresIn });
      this.logger.log(
        `Generated presigned delete URL for ${key}, expires in ${expiresIn}s`,
      );

      return url;
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned delete URL for ${key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned delete URL generation failed: ${error.message}`,
      );
    }
  }

  /**
   * Generate a presigned URL for HEAD operation (checking metadata/existence)
   */
  async getPresignedHeadUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const url = await getSignedUrl(this.s3Client, command, { expiresIn });
      this.logger.log(
        `Generated presigned head URL for ${key}, expires in ${expiresIn}s`,
      );

      return url;
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned head URL for ${key}`,
        error.stack,
      );
      throw new BadRequestException(
        `Presigned head URL generation failed: ${error.message}`,
      );
    }
  }

  /**
   * Get public URL for a file
   */
  getPublicUrl(key: string): string {
    if (this.publicUrl) {
      return `${this.publicUrl}/${key}`;
    }
    return `https://${this.bucketName}.r2.cloudflarestorage.com/${key}`;
  }

  /**
   * Delete all files with a specific prefix
   */
  async deleteByPrefix(prefix: string): Promise<number> {
    let deletedCount = 0;
    let continuationToken: string | undefined;

    try {
      do {
        const listResult = await this.list({ prefix, continuationToken });

        if (listResult.files.length > 0) {
          const keys = listResult.files.map((f) => f.key);
          await this.deleteMultiple(keys);
          deletedCount += keys.length;
        }

        continuationToken = listResult.continuationToken;
      } while (continuationToken);

      this.logger.log(`Deleted ${deletedCount} files with prefix: ${prefix}`);
      return deletedCount;
    } catch (error) {
      this.logger.error(
        `Failed to delete files with prefix: ${prefix}`,
        error.stack,
      );
      throw new BadRequestException(
        `Delete by prefix failed: ${error.message}`,
      );
    }
  }
}
