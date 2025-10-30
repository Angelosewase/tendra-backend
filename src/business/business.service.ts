import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import {
  Business,
  BusinessDocument,
  DocumentType,
} from './entities/business.entity';
import { StorageService } from '../storage/storage.service';

export interface DocumentUploadResult {
  key: string;
  url: string;
  filename: string;
  mimeType?: string;
  size?: number;
  type?: DocumentType;
}

@Injectable()
export class BusinessService {
  private readonly logger = new Logger(BusinessService.name);

  constructor(
    @InjectModel(Business.name) private businessModel: Model<BusinessDocument>,
    private storageService: StorageService,
  ) {}

  async create(
    createBusinessDto: CreateBusinessDto,
    ownerId?: string,
  ): Promise<Business> {
    try {
      const businessData: Partial<Business> = {
        ...createBusinessDto,
        owner: ownerId ? new Types.ObjectId(ownerId) : undefined,
        isActive: true,
      };

      const business = new this.businessModel(businessData);
      const savedBusiness = await business.save();

      this.logger.log(`Business created: ${savedBusiness._id}`);
      return savedBusiness;
    } catch (error) {
      this.logger.error('Failed to create business', error.stack);
      throw new BadRequestException(
        `Failed to create business: ${error.message}`,
      );
    }
  }

  async findAll(ownerId?: string): Promise<Business[]> {
    try {
      const query: any = {};
      if (ownerId) {
        query.owner = new Types.ObjectId(ownerId);
      }

      return await this.businessModel
        .find(query)
        .populate('owner', 'firstName lastName email')
        .exec();
    } catch (error) {
      this.logger.error('Failed to fetch businesses', error.stack);
      throw new BadRequestException(
        `Failed to fetch businesses: ${error.message}`,
      );
    }
  }

  async findOne(id: string, ownerId?: string): Promise<BusinessDocument> {
    try {
      const query: any = { _id: new Types.ObjectId(id) };
      if (ownerId) {
        query.owner = new Types.ObjectId(ownerId);
      }

      const business = await this.businessModel
        .findOne(query)
        .populate('owner', 'firstName lastName email')
        .exec();

      if (!business) {
        throw new NotFoundException(`Business with ID ${id} not found`);
      }

      return business;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Failed to fetch business ${id}`, error.stack);
      throw new BadRequestException(
        `Failed to fetch business: ${error.message}`,
      );
    }
  }

  async update(
    id: string,
    updateBusinessDto: UpdateBusinessDto,
    ownerId?: string,
  ): Promise<Business> {
    try {
      const query: any = { _id: new Types.ObjectId(id) };
      if (ownerId) {
        query.owner = new Types.ObjectId(ownerId);
      }

      const updatedBusiness = await this.businessModel
        .findOneAndUpdate(query, updateBusinessDto, {
          new: true,
          runValidators: true,
        })
        .populate('owner', 'firstName lastName email')
        .exec();

      if (!updatedBusiness) {
        throw new NotFoundException(`Business with ID ${id} not found`);
      }

      this.logger.log(`Business updated: ${id}`);
      return updatedBusiness;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Failed to update business ${id}`, error.stack);
      throw new BadRequestException(
        `Failed to update business: ${error.message}`,
      );
    }
  }

  async remove(id: string, ownerId?: string): Promise<void> {
    try {
      const query: any = { _id: new Types.ObjectId(id) };
      if (ownerId) {
        query.owner = new Types.ObjectId(ownerId);
      }

      const business = await this.findOne(id, ownerId);

      // Delete all documents associated with this business
      if (business.documents && business.documents.length > 0) {
        const documentKeys = business.documents.map((doc) => doc.key);
        await this.storageService.deleteMultiple(documentKeys);
        this.logger.log(
          `Deleted ${documentKeys.length} documents for business ${id}`,
        );
      }

      await this.businessModel
        .deleteOne({ _id: new Types.ObjectId(id) })
        .exec();
      this.logger.log(`Business deleted: ${id}`);
    } catch (error) {
      this.logger.error(`Failed to delete business ${id}`, error.stack);
      throw new BadRequestException(
        `Failed to delete business: ${error.message}`,
      );
    }
  }

  async findByOwner(ownerId: string): Promise<Business[]> {
    try {
      return await this.businessModel
        .find({ owner: new Types.ObjectId(ownerId) })
        .populate('owner', 'firstName lastName email')
        .exec();
    } catch (error) {
      this.logger.error(
        `Failed to fetch businesses for owner ${ownerId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to fetch businesses: ${error.message}`,
      );
    }
  }

  async uploadDocument(
    businessId: string,
    file: Express.Multer.File,
    type?: DocumentType,
    notes?: string,
    ownerId?: string,
  ): Promise<DocumentUploadResult> {
    try {
      const business: BusinessDocument = await this.findOne(businessId, ownerId);

      // Generate unique key for the file
      const timestamp = Date.now();
      const sanitizedFilename = file.originalname.replace(
        /[^a-zA-Z0-9.-]/g,
        '_',
      );
      const key = `businesses/${businessId}/${timestamp}_${sanitizedFilename}`;

      // Upload to storage
      const uploadResult = await this.storageService.upload(key, file.buffer, {
        contentType: file.mimetype,
        metadata: {
          businessId,
          originalName: file.originalname,
          uploadedBy: ownerId || 'system',
        },
      });

      // Create file metadata
      const fileMeta = {
        filename: file.originalname,
        key: uploadResult.key,
        mimeType: file.mimetype,
        size: uploadResult.size,
        uploadedAt: new Date(),
        type,
        notes,
      };

      // Add to business documents
      business.documents.push(fileMeta);
      await business.save();

      this.logger.log(`Document uploaded for business ${businessId}: ${key}`);

      return {
        key: uploadResult.key,
        url: uploadResult.url,
        filename: file.originalname,
        mimeType: file.mimetype,
        size: uploadResult.size,
        type,
      };
    } catch (error) {
      this.logger.error(
        `Failed to upload document for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to upload document: ${error.message}`,
      );
    }
  }

  async downloadDocument(
    businessId: string,
    documentKey: string,
    ownerId?: string,
  ): Promise<Buffer> {
    try {
      const business = await this.findOne(businessId, ownerId);

      // Verify the document belongs to this business
      const document = business.documents.find(
        (doc) => doc.key === documentKey,
      );
      if (!document) {
        throw new NotFoundException(
          `Document ${documentKey} not found in business ${businessId}`,
        );
      }

      return await this.storageService.download(documentKey);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        `Failed to download document ${documentKey} for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to download document: ${error.message}`,
      );
    }
  }

  async deleteDocument(
    businessId: string,
    documentKey: string,
    ownerId?: string,
  ): Promise<void> {
    try {
      const business: BusinessDocument = await this.findOne(businessId, ownerId);

      // Find and remove the document from business
      const documentIndex = business.documents.findIndex(
        (doc) => doc.key === documentKey,
      );
      if (documentIndex === -1) {
        throw new NotFoundException(
          `Document ${documentKey} not found in business ${businessId}`,
        );
      }

      // Remove from storage
      await this.storageService.delete(documentKey);

      // Remove from business documents array
      business.documents.splice(documentIndex, 1);
      await business.save();

      this.logger.log(
        `Document deleted for business ${businessId}: ${documentKey}`,
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        `Failed to delete document ${documentKey} for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to delete document: ${error.message}`,
      );
    }
  }

  async getDocuments(
    businessId: string,
    type?: DocumentType,
    ownerId?: string,
  ): Promise<any[]> {
    try {
      const business = await this.findOne(businessId, ownerId);

      let documents = business.documents;
      if (type) {
        documents = documents.filter((doc) => doc.type === type);
      }

      return documents.map((doc) => ({
        ...((doc as any).toObject ? (doc as any).toObject() : doc),
        url: this.storageService.getPublicUrl(doc.key),
      }));
    } catch (error) {
      this.logger.error(
        `Failed to get documents for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to get documents: ${error.message}`,
      );
    }
  }

  async getComplianceScore(
    businessId: string,
    ownerId?: string,
  ): Promise<number> {
    try {
      const business = await this.findOne(businessId, ownerId);
      return (business as any).complianceScore;
    } catch (error) {
      this.logger.error(
        `Failed to get compliance score for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to get compliance score: ${error.message}`,
      );
    }
  }

  async getExpiringDocuments(
    businessId: string,
    days: number = 30,
    ownerId?: string,
  ): Promise<any[]> {
    try {
      const business = await this.findOne(businessId, ownerId);
      return (business as any).hasExpiringDocuments(days);
    } catch (error) {
      this.logger.error(
        `Failed to get expiring documents for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to get expiring documents: ${error.message}`,
      );
    }
  }

  async updateDocumentMetadata(
    businessId: string,
    documentKey: string,
    updates: { type?: DocumentType; notes?: string; expiresAt?: Date },
    ownerId?: string,
  ): Promise<void> {
    try {
      const business: BusinessDocument = await this.findOne(businessId, ownerId);

      const document = business.documents.find(
        (doc) => doc.key === documentKey,
      );
      if (!document) {
        throw new NotFoundException(
          `Document ${documentKey} not found in business ${businessId}`,
        );
      }

      // Update the document metadata
      Object.assign(document, updates);
      await business.save();

      this.logger.log(
        `Document metadata updated for business ${businessId}: ${documentKey}`,
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        `Failed to update document metadata ${documentKey} for business ${businessId}`,
        error.stack,
      );
      throw new BadRequestException(
        `Failed to update document metadata: ${error.message}`,
      );
    }
  }
}
