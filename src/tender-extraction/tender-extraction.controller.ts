import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Logger,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { TenderExtractionService } from './tender-extraction.service';
import {
  ExtractTenderDto,
  ExtractTenderResponseDto,
} from './dto/extract-tender.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PDFParse } = require('pdf-parse');

/**
 * Controller for tender document extraction using AI
 * 
 * This controller provides endpoints to extract structured information from tender documents
 * using Google Gemini AI. All endpoints require JWT authentication.
 * 
 * Features:
 * - Extract from plain text
 * - Extract from PDF or text files
 * - Extracts all 32 fields as specified in the tender document specification
 * - Returns structured data with proper types (arrays, objects, dates, etc.)
 * 
 * @requires JWT Authentication - All endpoints require a valid JWT token in the Authorization header
 */
@ApiTags('tender-extraction')
@Controller('tender-extraction')
export class TenderExtractionController {
  private readonly logger = new Logger(TenderExtractionController.name);

  constructor(
    private readonly tenderExtractionService: TenderExtractionService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('extract-from-text')
  @ApiOperation({
    summary: 'Extract tender information from text',
    description:
      'Extracts structured tender data from provided text content using AI (Google Gemini). Requires authentication. Extracts all 32 fields including metadata, scope, requirements, eligibility criteria, evaluation criteria, and contractual information.',
  })
  @ApiResponse({
    status: 200,
    description: 'Tender data extracted successfully',
    type: ExtractTenderResponseDto,
    schema: {
      example: {
        data: {
          procuringEntityName: 'Ministry of Public Works',
          tenderReferenceNumber: 'TEN-2024-001',
          tenderTitle: 'Construction of Highway Section A-B',
          dateOfIssue: '2024-01-15',
          deadlineForSubmission: '2024-02-15T17:00:00Z',
          contactDetails: {
            name: 'John Doe',
            email: 'procurement@example.gov',
            phone: '+1234567890',
            address: '123 Government St, City',
          },
          scopeOfWork: 'Construction of 10km highway section',
          technicalSpecifications: [
            'Minimum 5 years experience in road construction',
            'ISO 9001 certification required',
          ],
          estimatedBudget: {
            amount: 5000000,
            currency: 'USD',
            raw: 'USD 5,000,000',
          },
        },
        metadata: {
          extractionDate: '2024-01-20T10:30:00.000Z',
          model: 'gemini-1.5-pro',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid input or extraction failed',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'string',
          example: 'Document text cannot be empty',
        },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Unauthorized' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - AI extraction service error',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 500 },
        message: {
          type: 'string',
          example: 'Failed to extract tender data: AI service unavailable',
        },
        error: { type: 'string', example: 'Internal Server Error' },
      },
    },
  })
  @ApiBody({
    type: ExtractTenderDto,
    description: 'Tender document text content',
    examples: {
      'sample-tender': {
        summary: 'Sample tender document text',
        value: {
          text: 'TENDER NOTICE\n\nProcuring Entity: Ministry of Public Works\nTender Reference: TEN-2024-001\nTitle: Construction of Highway Section A-B\n\nDeadline: February 15, 2024 at 5:00 PM\nContact: procurement@example.gov\n\nScope: Construction of 10km highway section with asphalt paving...',
        },
      },
    },
  })
  async extractFromText(
    @Body() extractDto: ExtractTenderDto,
  ): Promise<ExtractTenderResponseDto> {
    try {
      const data = await this.tenderExtractionService.extractTenderData(
        extractDto.text,
      );

      return {
        data,
        metadata: {
          extractionDate: new Date().toISOString(),
          model: 'gemini-1.5-pro',
        },
      };
    } catch (error) {
      this.logger.error('Error extracting from text', error);
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to extract tender data',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('extract-from-file')
  @ApiOperation({
    summary: 'Extract tender information from uploaded file',
    description:
      'Upload a PDF or text file and extract structured tender data using AI (Google Gemini). Requires authentication. Supports PDF and plain text files. Extracts all 32 fields including metadata, scope, requirements, eligibility criteria, evaluation criteria, and contractual information.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF or text file containing the tender document',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Tender data extracted successfully from file',
    type: ExtractTenderResponseDto,
    schema: {
      example: {
        data: {
          procuringEntityName: 'Ministry of Public Works',
          tenderReferenceNumber: 'TEN-2024-001',
          tenderTitle: 'Construction of Highway Section A-B',
          dateOfIssue: '2024-01-15',
          deadlineForSubmission: '2024-02-15T17:00:00Z',
          contactDetails: {
            name: 'John Doe',
            email: 'procurement@example.gov',
            phone: '+1234567890',
          },
          scopeOfWork: 'Construction of 10km highway section',
          technicalSpecifications: [
            'Minimum 5 years experience in road construction',
            'ISO 9001 certification required',
          ],
          estimatedBudget: {
            amount: 5000000,
            currency: 'USD',
          },
        },
        metadata: {
          extractionDate: '2024-01-20T10:30:00.000Z',
          model: 'gemini-1.5-pro',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid file or extraction failed',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'string',
          examples: [
            'No file uploaded',
            'Unsupported file type. Please upload a PDF or text file.',
            'File appears to be empty',
            'Failed to parse PDF file',
          ],
        },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Unauthorized' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @ApiResponse({
    status: 413,
    description: 'Payload too large - file size exceeds limit',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 413 },
        message: { type: 'string', example: 'File too large' },
        error: { type: 'string', example: 'Payload Too Large' },
      },
    },
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - AI extraction service error',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 500 },
        message: {
          type: 'string',
          example: 'Failed to extract tender data: AI service unavailable',
        },
        error: { type: 'string', example: 'Internal Server Error' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async extractFromFile(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ExtractTenderResponseDto> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    try {
      let documentText: string;

      // Handle PDF files
      if (file.mimetype === 'application/pdf' || file.originalname.endsWith('.pdf')) {
        try {
          const parser = new PDFParse({ data: file.buffer });
          const pdfData = await parser.getText();
          documentText = pdfData.text;
        } catch (error) {
          this.logger.error('Error parsing PDF', error);
          throw new BadRequestException('Failed to parse PDF file');
        }
      }
      // Handle text files
      else if (
        file.mimetype.startsWith('text/') ||
        file.originalname.endsWith('.txt')
      ) {
        documentText = file.buffer.toString('utf-8');
      } else {
        throw new BadRequestException(
          'Unsupported file type. Please upload a PDF or text file.',
        );
      }

      if (!documentText || documentText.trim().length === 0) {
        throw new BadRequestException('File appears to be empty');
      }

      const data = await this.tenderExtractionService.extractTenderData(
        documentText,
      );

      return {
        data,
        metadata: {
          extractionDate: new Date().toISOString(),
          model: 'gemini-1.5-pro',
        },
      };
    } catch (error) {
      this.logger.error('Error extracting from file', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to extract tender data',
      );
    }
  }
}

