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
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BusinessService, DocumentUploadResult } from './business.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { DocumentType } from './entities/business.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserI } from '../auth/auth.service';
import * as userSchema from '../auth/schemas/user.schema';

@ApiTags('Business')
@Controller('business')
@UseGuards(JwtAuthGuard)
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user business profile' })
  @Get('profile')
  getProfile(@CurrentUser() user: userSchema.UserDocument) {
    return this.businessService.findByOwner((user as UserI)._id.toString());
  }

  @ApiBearerAuth()
  @Post()
  create(
    @Body() createBusinessDto: CreateBusinessDto,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.create(
      createBusinessDto,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Get()
  findAll(@CurrentUser() user: userSchema.UserDocument) {
    return this.businessService.findAll((user as UserI)._id.toString());
  }

  @ApiBearerAuth()
  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.findOne(id, (user as UserI)._id.toString());
  }

  @ApiBearerAuth()
  @Get(':id/documents')
  getDocuments(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
    @Query('type') type?: DocumentType,
  ) {
    return this.businessService.getDocuments(
      id,
      type,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Get(':id/compliance-score')
  getComplianceScore(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.getComplianceScore(
      id,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Get(':id/expiring-documents')
  getExpiringDocuments(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
    @Query('days') days?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 30;
    return this.businessService.getExpiringDocuments(
      id,
      daysNum,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateBusinessDto: UpdateBusinessDto,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.update(
      id,
      updateBusinessDto,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Post(':id/documents')
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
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
  ): Promise<DocumentUploadResult> {
    return this.businessService.uploadDocument(
      id,
      file,
      type,
      notes,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Get('documents/:key/download')
  downloadDocument(
    @Param('key') key: string,
    @Query('businessId') businessId: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.downloadDocument(
      businessId,
      key,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Delete('documents/:key')
  deleteDocument(
    @Param('key') key: string,
    @Query('businessId') businessId: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.deleteDocument(
      businessId,
      key,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Patch('documents/:key/metadata')
  updateDocumentMetadata(
    @Param('key') key: string,
    @Body() updates: { type?: DocumentType; notes?: string; expiresAt?: Date },
    @Query('businessId') businessId: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.updateDocumentMetadata(
      businessId,
      key,
      updates,
      (user as UserI)._id.toString(),
    );
  }

  @ApiBearerAuth()
  @Delete(':id')
  remove(
    @Param('id') id: string,
    @CurrentUser() user: userSchema.UserDocument,
  ) {
    return this.businessService.remove(id, (user as UserI)._id.toString());
  }
}
