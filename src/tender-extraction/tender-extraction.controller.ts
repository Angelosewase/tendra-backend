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
import {
  FindInsightsDto,
} from './dto/find-insights.dto';
import {
  AnalyzeDocumentDto,
  AnalyzeDocumentResponseDto,
  AnalysisType,
} from './dto/analyze-document.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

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
        },
      };
    } catch (error) {
      this.logger.error('Error extracting from text', error);
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to extract tender data',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('extract-from-file')
  @ApiOperation({
    summary: 'Extract tender information from uploaded file',
    description:
      'Upload a PDF or text file and extract structured tender data using AI. Requires authentication. PDF files are converted to markdown using Docling before extraction. Supports PDF and plain text files. Extracts all 32 fields including metadata, scope, requirements, eligibility criteria, evaluation criteria, and contractual information.',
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
            'Failed to convert PDF file',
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
      const data =
        await this.tenderExtractionService.extractTenderDataFromFile(file);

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
        error instanceof Error
          ? error.message
          : 'Failed to extract tender data',
      );
    }
  }

  // ============ FIND INSIGHTS ENDPOINTS ============

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('find-insights')
  @ApiOperation({
    summary: 'Find insights from tender document text or uploaded file',
    description:
      'Analyzes a tender document and extracts key insights, deadlines, risks, and opportunities. Supports text input OR fileId for already uploaded files.',
  })
  @ApiBody({
    type: FindInsightsDto,
    description: 'Tender document text or file reference',
    examples: {
      'text-input': {
        summary: 'Using text content',
        value: {
          text: 'TENDER NOTICE\n\nProcuring Entity: Ministry of Public Works...',
          focusAreas: ['budget', 'timeline'],
        },
      },
      'file-input': {
        summary: 'Using uploaded file ID',
        value: {
          fileId: '507f1f77bcf86cd799439011',
          focusAreas: ['requirements', 'eligibility'],
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Insights extracted successfully',
    schema: {
      type: 'string',
      example: 'EXECUTIVE SUMMARY:\nThis tender is for a construction project...\n\nKEY INSIGHTS:\n1. Budget: Estimated value of $5M...\n\nKEY DEADLINES:\n- Submission deadline: February 15, 2024 (30 days remaining)...',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid input or extraction failed',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
  })
  async findInsights(
    @Body() findInsightsDto: FindInsightsDto,
    @CurrentUser() user: any,
  ): Promise<string> {
    if (!findInsightsDto.text && !findInsightsDto.fileId) {
      throw new BadRequestException(
        'Either text or fileId must be provided',
      );
    }

    try {
      if (findInsightsDto.fileId) {
        return await this.tenderExtractionService.findInsightsFromUploadedFile(
          findInsightsDto.fileId,
          user._id.toString(),
          findInsightsDto.focusAreas,
        );
      }

      return await this.tenderExtractionService.findInsights(
        findInsightsDto.text!,
        findInsightsDto.focusAreas,
      );
    } catch (error) {
      this.logger.error('Error finding insights', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to extract insights',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('find-insights-from-file')
  @ApiOperation({
    summary: 'Find insights from uploaded file',
    description:
      'Upload a PDF or text file and extract key insights, deadlines, risks, and opportunities.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF or text file containing the tender document',
        },
        focusAreas: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific areas to focus insights on',
          example: ['budget', 'timeline', 'requirements'],
        },
      },
      required: ['file'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Insights extracted successfully from file',
    schema: {
      type: 'string',
      example: 'EXECUTIVE SUMMARY:\nThis tender is for a construction project...\n\nKEY INSIGHTS:\n1. Budget: Estimated value of $5M...\n\nKEY DEADLINES:\n- Submission deadline: February 15, 2024 (30 days remaining)...',
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid file or extraction failed',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
  })
  @UseInterceptors(FileInterceptor('file'))
  async findInsightsFromFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { focusAreas?: string | string[] },
  ): Promise<string> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    try {
      const focusAreas = body.focusAreas
        ? Array.isArray(body.focusAreas)
          ? body.focusAreas
          : JSON.parse(body.focusAreas)
        : undefined;

      return await this.tenderExtractionService.findInsightsFromFile(
        file,
        focusAreas,
      );
    } catch (error) {
      this.logger.error('Error finding insights from file', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to extract insights from file',
      );
    }
  }

  // ============ ANALYZE DOCUMENT ENDPOINTS ============

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('analyze-document')
  @ApiOperation({
    summary: 'Analyze tender document comprehensively',
    description:
      'Performs comprehensive or focused analysis of a tender document. Supports text input OR fileId for already uploaded files. Available analysis types: comprehensive, quick, eligibility, technical, financial, compliance.',
  })
  @ApiBody({
    type: AnalyzeDocumentDto,
    description: 'Document content and analysis options',
    examples: {
      'comprehensive-text': {
        summary: 'Comprehensive analysis with text',
        value: {
          text: 'TENDER NOTICE\n\nProcuring Entity: Ministry of Public Works...',
          analysisType: 'comprehensive',
        },
      },
      'eligibility-file': {
        summary: 'Eligibility analysis with uploaded file',
        value: {
          fileId: '507f1f77bcf86cd799439011',
          analysisType: 'eligibility',
        },
      },
      'custom-questions': {
        summary: 'Analysis with custom questions',
        value: {
          fileId: '507f1f77bcf86cd799439011',
          analysisType: 'quick',
          customQuestions: [
            'What is the estimated budget?',
            'What are the main eligibility requirements?',
          ],
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Document analyzed successfully',
    type: AnalyzeDocumentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid input or analysis failed',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
  })
  async analyzeDocument(
    @Body() analyzeDocumentDto: AnalyzeDocumentDto,
    @CurrentUser() user: any,
  ): Promise<string> {
    if (!analyzeDocumentDto.text && !analyzeDocumentDto.fileId) {
      throw new BadRequestException(
        'Either text or fileId must be provided',
      );
    }

    try {
      if (analyzeDocumentDto.fileId) {
        return await this.tenderExtractionService.analyzeDocumentFromUploadedFile(
          analyzeDocumentDto.fileId,
          user._id.toString(),
          analyzeDocumentDto.analysisType,
          analyzeDocumentDto.customQuestions,
        );
      }

      return await this.tenderExtractionService.analyzeDocument(
        analyzeDocumentDto.text!,
        analyzeDocumentDto.analysisType,
        analyzeDocumentDto.customQuestions,
      );
    } catch (error) {
      this.logger.error('Error analyzing document', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to analyze document',
      );
    }
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('analyze-document-from-file')
  @ApiOperation({
    summary: 'Analyze tender document from uploaded file',
    description:
      'Upload a PDF or text file and perform comprehensive or focused analysis. Available analysis types: comprehensive, quick, eligibility, technical, financial, compliance.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'PDF or text file containing the tender document',
        },
        analysisType: {
          type: 'string',
          enum: ['comprehensive', 'quick', 'eligibility', 'technical', 'financial', 'compliance'],
          description: 'Type of analysis to perform',
          default: 'comprehensive',
        },
        customQuestions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Custom questions to answer about the document',
        },
      },
      required: ['file'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Document analyzed successfully from file',
    type: AnalyzeDocumentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid file or analysis failed',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
  })
  @UseInterceptors(FileInterceptor('file'))
  async analyzeDocumentFromFile(
    @UploadedFile() file: Express.Multer.File,
    @Body()
    body: {
      analysisType?: string;
      customQuestions?: string | string[];
    },
  ): Promise<string> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    try {
      const analysisType = (body.analysisType as AnalysisType) || AnalysisType.COMPREHENSIVE;
      const customQuestions = body.customQuestions
        ? Array.isArray(body.customQuestions)
          ? body.customQuestions
          : JSON.parse(body.customQuestions)
        : undefined;

      return await this.tenderExtractionService.analyzeDocumentFromFile(
        file,
        analysisType,
        customQuestions,
      );
    } catch (error) {
      this.logger.error('Error analyzing document from file', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to analyze document from file',
      );
    }
  }

  // ============ TEST ENDPOINT ============

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('test-llm')
  @ApiOperation({
    summary: 'Test LLM connection',
    description:
      'Tests the LLM API connection with a simple request. Returns success status and response details.',
  })
  @ApiResponse({
    status: 200,
    description: 'LLM connection test result',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        message: {
          type: 'string',
          example: 'LLM connection test successful',
        },
        details: {
          type: 'object',
          properties: {
            model: { type: 'string', example: 'gpt-4o' },
            responseTime: { type: 'number', example: 1234 },
            response: { type: 'object' },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
  })
  async testLLM() {
    try {
      return await this.tenderExtractionService.testLLMconnection();
    } catch (error) {
      this.logger.error('Error testing  connection', error);
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'Failed to test LLM connection',
      );
    }
  }
}
