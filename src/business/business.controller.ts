import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseInterceptors,
  UploadedFile,
  Query,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import { BusinessService, DocumentUploadResult } from './business.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { DocumentType } from './entities/business.entity';

@Controller('business')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post()
  create(@Body() createBusinessDto: CreateBusinessDto) {
    return this.businessService.create(createBusinessDto);
  }

  @Get()
  findAll(@Query('ownerId') ownerId?: string) {
    return this.businessService.findAll(ownerId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query('ownerId') ownerId?: string) {
    return this.businessService.findOne(id, ownerId);
  }

  @Get(':id/documents')
  getDocuments(
    @Param('id') id: string,
    @Query('type') type?: DocumentType,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.getDocuments(id, type, ownerId);
  }

  @Get(':id/compliance-score')
  getComplianceScore(
    @Param('id') id: string,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.getComplianceScore(id, ownerId);
  }

  @Get(':id/expiring-documents')
  getExpiringDocuments(
    @Param('id') id: string,
    @Query('days') days?: string,
    @Query('ownerId') ownerId?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 30;
    return this.businessService.getExpiringDocuments(id, daysNum, ownerId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateBusinessDto: UpdateBusinessDto,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.update(id, updateBusinessDto, ownerId);
  }

  @Post(':id/documents')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
          new FileTypeValidator({
            fileType: /(pdf|doc|docx|jpg|jpeg|png|gif)$/,
          }),
        ],
      }),
    )
    file: Express.Multer.File,
    @Query('type') type?: DocumentType,
    @Query('notes') notes?: string,
    @Query('ownerId') ownerId?: string,
  ): Promise<DocumentUploadResult> {
    return this.businessService.uploadDocument(id, file, type, notes, ownerId);
  }

  @Get('documents/:key/download')
  downloadDocument(
    @Param('key') key: string,
    @Query('businessId') businessId: string,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.downloadDocument(businessId, key, ownerId);
  }

  @Delete('documents/:key')
  deleteDocument(
    @Param('key') key: string,
    @Query('businessId') businessId: string,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.deleteDocument(businessId, key, ownerId);
  }

  @Patch('documents/:key/metadata')
  updateDocumentMetadata(
    @Param('key') key: string,
    @Body() updates: { type?: DocumentType; notes?: string; expiresAt?: Date },
    @Query('businessId') businessId: string,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.businessService.updateDocumentMetadata(
      businessId,
      key,
      updates,
      ownerId,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query('ownerId') ownerId?: string) {
    return this.businessService.remove(id, ownerId);
  }
}
