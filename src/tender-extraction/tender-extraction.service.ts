import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateObject, generateText } from 'ai';
import { z } from 'zod';
import { TenderData } from './interfaces/tender-data.interface';
import { FilesService } from '../files/files.service';
import { InsightsResponse, TenderInsight } from './dto/find-insights.dto';
import { DocumentAnalysis, AnalysisType } from './dto/analyze-document.dto';
// import { DoclingService } from '../docling/docling.service';
import { createOpenRouter, openrouter } from '@openrouter/ai-sdk-provider';

const ContactDetailsSchema = z
  .object({
    name: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
  })
  .or(z.string());

const TimeframeSchema = z
  .object({
    start: z.string().optional(),
    end: z.string().optional(),
    durationText: z.string().optional(),
  })
  .or(z.string());

const EstimatedBudgetSchema = z
  .object({
    amount: z.number().optional(),
    currency: z.string().optional(),
    raw: z.string().optional(),
  })
  .or(z.string());

const BillOfQuantitiesItemSchema = z.object({
  item: z.string().optional(),
  description: z.string().optional(),
  quantity: z.number().optional(),
  unit: z.string().optional(),
  rate: z.number().optional(),
  total: z.number().optional(),
});

const BillOfQuantitiesSchema = z
  .array(BillOfQuantitiesItemSchema)
  .or(z.string());

const BidSecuritySchema = z
  .object({
    amount: z.number().optional(),
    currency: z.string().optional(),
    validity: z.string().optional(),
    raw: z.string().optional(),
  })
  .or(z.string());

const LotSchema = z.object({
  lotNumber: z.string().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
});

const LottingSchema = z.array(LotSchema).or(z.string());

const PreBidMeetingDetailsSchema = z
  .object({
    date: z.string().optional(),
    location: z.string().optional(),
    attendanceRequired: z.boolean().optional(),
    raw: z.string().optional(),
  })
  .or(z.string());

const TenderDataSchema = z.object({
  procuringEntityName: z.string().optional(),
  tenderReferenceNumber: z.string().optional(),
  tenderTitle: z.string().optional(),
  dateOfIssue: z.string().optional(),
  deadlineForSubmission: z.string().optional(),
  tenderOpeningDate: z.string().optional(),
  submissionAddress: z.string().optional(),
  contactDetails: ContactDetailsSchema.optional(),
  scopeOfWork: z.string().optional(),
  technicalSpecifications: z.array(z.string()).or(z.string()).optional(),
  locationOfWork: z.string().optional(),
  timeframe: TimeframeSchema.optional(),
  estimatedBudget: EstimatedBudgetSchema.optional(),
  billOfQuantities: BillOfQuantitiesSchema.optional(),
  eligibilityCriteria: z.array(z.string()).or(z.string()).optional(),
  requiredBidderDocumentation: z.array(z.string()).or(z.string()).optional(),
  bidSecurity: BidSecuritySchema.optional(),
  bidValidityPeriod: z.string().optional(),
  currencyOfBid: z.string().optional(),
  requiredSubmittals: z.array(z.string()).or(z.string()).optional(),
  legalContractConditions: z.string().optional(),
  evaluationCriteria: z.array(z.string()).or(z.string()).optional(),
  submissionRequirements: z.array(z.string()).or(z.string()).optional(),
  lotting: LottingSchema.optional(),
  contractType: z.string().optional(),
  paymentTerms: z.array(z.string()).or(z.string()).optional(),
  performanceBonds: z.array(z.string()).or(z.string()).optional(),
  subcontractingRules: z.string().optional(),
  languageRequirement: z.string().optional(),
  preBidMeetingDetails: PreBidMeetingDetailsSchema.optional(),
  amendments: z.array(z.string()).or(z.string()).optional(),
  tenderSubmissionLotNumber: z.string().optional(),
});

interface ExtractionSection {
  name: string;
  description: string;
  fields: string[];
  schema: z.ZodObject<any>;
  priority: number; // Higher priority = extract first
}

@Injectable()
export class TenderExtractionService {
  private readonly logger = new Logger(TenderExtractionService.name);
  private readonly model;
  private readonly MAX_DOCUMENT_LENGTH = 50000; // Truncate very long documents

  private readonly extractionSections: ExtractionSection[] = [
    {
      name: 'Basic Metadata',
      description: 'Tender identification and key dates',
      priority: 1,
      fields: [
        'procuringEntityName',
        'tenderReferenceNumber',
        'tenderTitle',
        'dateOfIssue',
        'deadlineForSubmission',
        'tenderOpeningDate',
      ],
      schema: z.object({
        procuringEntityName: z.string().nullable(),
        tenderReferenceNumber: z.string().nullable(),
        tenderTitle: z.string().nullable(),
        dateOfIssue: z.string().nullable(),
        deadlineForSubmission: z.string().nullable(),
        tenderOpeningDate: z.string().nullable(),
      }),
    },
    {
      name: 'Submission & Contact Information',
      description: 'Where and how to submit, contact details',
      priority: 1,
      fields: ['submissionAddress', 'contactDetails'],
      schema: z.object({
        submissionAddress: z.string().nullable(),
        contactDetails: ContactDetailsSchema.nullable(),
      }),
    },
    {
      name: 'Scope & Technical Requirements',
      description: 'What work needs to be done and technical specifications',
      priority: 2,
      fields: [
        'scopeOfWork',
        'technicalSpecifications',
        'locationOfWork',
        'timeframe',
      ],
      schema: z.object({
        scopeOfWork: z.string().nullable(),
        technicalSpecifications: z.array(z.string()).or(z.string()).nullable(),
        locationOfWork: z.string().nullable(),
        timeframe: TimeframeSchema.nullable(),
      }),
    },
    {
      name: 'Budget & Quantities',
      description: 'Estimated budget and bill of quantities',
      priority: 2,
      fields: ['estimatedBudget', 'billOfQuantities'],
      schema: z.object({
        estimatedBudget: EstimatedBudgetSchema.nullable(),
        billOfQuantities: BillOfQuantitiesSchema.nullable(),
      }),
    },
    {
      name: 'Eligibility & Documentation',
      description: 'Who can bid and what documentation is required',
      priority: 3,
      fields: ['eligibilityCriteria', 'requiredBidderDocumentation'],
      schema: z.object({
        eligibilityCriteria: z.array(z.string()).or(z.string()).nullable(),
        requiredBidderDocumentation: z
          .array(z.string())
          .or(z.string())
          .nullable(),
      }),
    },
    {
      name: 'Bid Security & Validity',
      description: 'Bid security requirements and validity period',
      priority: 3,
      fields: [
        'bidSecurity',
        'bidValidityPeriod',
        'currencyOfBid',
        'requiredSubmittals',
      ],
      schema: z.object({
        bidSecurity: BidSecuritySchema.nullable(),
        bidValidityPeriod: z.string().nullable(),
        currencyOfBid: z.string().nullable(),
        requiredSubmittals: z.array(z.string()).or(z.string()).nullable(),
      }),
    },
    {
      name: 'Legal & Contract Conditions',
      description: 'Legal terms and contract conditions',
      priority: 3,
      fields: ['legalContractConditions'],
      schema: z.object({
        legalContractConditions: z.string().nullable(),
      }),
    },
    {
      name: 'Evaluation & Submission',
      description: 'How bids will be evaluated and submission requirements',
      priority: 2,
      fields: [
        'evaluationCriteria',
        'submissionRequirements',
        'lotting',
        'tenderSubmissionLotNumber',
      ],
      schema: z.object({
        evaluationCriteria: z.array(z.string()).or(z.string()).nullable(),
        submissionRequirements: z.array(z.string()).or(z.string()).nullable(),
        lotting: LottingSchema.nullable(),
        tenderSubmissionLotNumber: z.string().nullable(),
      }),
    },
    {
      name: 'Contract Terms',
      description: 'Contract type, payment terms, and bonds',
      priority: 3,
      fields: ['contractType', 'paymentTerms', 'performanceBonds'],
      schema: z.object({
        contractType: z.string().nullable(),
        paymentTerms: z.array(z.string()).or(z.string()).nullable(),
        performanceBonds: z.array(z.string()).or(z.string()).nullable(),
      }),
    },
    {
      name: 'Administrative Details',
      description: 'Language, subcontracting, meetings, and amendments',
      priority: 4,
      fields: [
        'subcontractingRules',
        'languageRequirement',
        'preBidMeetingDetails',
        'amendments',
      ],
      schema: z.object({
        subcontractingRules: z.string().nullable(),
        languageRequirement: z.string().nullable(),
        preBidMeetingDetails: PreBidMeetingDetailsSchema.nullable(),
        amendments: z.array(z.string()).or(z.string()).nullable(),
      }),
    },
  ];

  constructor(
    private configService: ConfigService,
    private filesService: FilesService,
    // private doclingService: DoclingService,
  ) {
    this.model = this.initModel();
  }

  private initModel(): any {
    const openRouterApi = createOpenRouter({
      apiKey: this.configService.get<string>('OPEN_ROUTER_API_KEY'),
    });
    return openRouterApi.chat('mistralai/devstral-2512:free');
  }

  async processFile(file: Express.Multer.File): Promise<string> {
    if (!file) {
      throw new Error('No file provided');
    }

    const isPdf =
      file.mimetype === 'application/pdf' || file.originalname.endsWith('.pdf');
    const isText =
      file.mimetype.startsWith('text/') || file.originalname.endsWith('.txt');

    if (isText) {
      return file.buffer.toString('utf-8');
    }

    if (isPdf) {
      // Convert PDF to base64 data URL to pass directly to the model
      this.logger.log('Converting PDF to base64 data URL...');
      const base64Data = file.buffer.toString('base64');
      const fileDataUrl = `data:application/pdf;base64,${base64Data}`;
      this.logger.log('PDF converted to base64 data URL successfully');
      return fileDataUrl;

      // Commented out Docling conversion:
      // try {
      //   this.logger.log('Converting PDF to markdown using Docling...');
      //   const markdown = await this.doclingService.convertToMdx(
      //     file.buffer,
      //     file.originalname,
      //   );
      //   this.logger.log('PDF converted to markdown successfully');
      //   return markdown;
      // } catch (error) {
      //   this.logger.error('Error converting PDF with Docling', error);
      //   throw new Error(
      //     `Failed to convert PDF file: ${error instanceof Error ? error.message : 'Unknown error'}`,
      //   );
      // }
    }

    throw new Error('Unsupported file type. Please upload a PDF or text file.');
  }
  async extractTenderDataFromFile(
    file: Express.Multer.File,
  ): Promise<TenderData> {
    const documentText = await this.processFile(file);

    if (!documentText || documentText.trim().length === 0) {
      throw new Error('File appears to be empty');
    }

    return this.extractTenderData(documentText);
  }

  async extractTenderData(documentContent: string): Promise<TenderData> {
    if (!documentContent || documentContent.trim().length === 0) {
      throw new Error('Document content cannot be empty');
    }

    try {
      const isFile = this.isDataUrl(documentContent);

      // Truncate only if it's text content (not a data URL for PDF)
      const processedContent = isFile
        ? documentContent
        : documentContent.length > this.MAX_DOCUMENT_LENGTH
          ? documentContent.substring(0, this.MAX_DOCUMENT_LENGTH) +
            '\n\n[Document truncated due to length]'
          : documentContent;

      this.logger.log(
        `Starting section-specific AI extraction (${this.extractionSections.length} sections)...`,
      );
      this.logger.log(
        isFile
          ? 'Processing PDF file directly'
          : `Document length: ${processedContent.length} characters`,
      );
      const sortedSections = [...this.extractionSections].sort(
        (a, b) => a.priority - b.priority,
      );

      const sectionResults: Partial<TenderData>[] = [];

      for (let i = 0; i < sortedSections.length; i++) {
        const section = sortedSections[i];
        this.logger.log(
          `Processing section ${i + 1}/${sortedSections.length}: ${section.name}`,
        );

        const sectionData = await this.extractSectionSafe(
          processedContent,
          section,
        );
        sectionResults.push(sectionData);

        if (i < sortedSections.length - 1) {
          await this.delay(2000);
        }
      }

      const mergedData = this.mergeExtractions(sectionResults);

      const extractedFields = Object.keys(mergedData).filter(
        (key) => mergedData[key as keyof TenderData] != null,
      );

      this.logger.log(
        `Successfully extracted ${extractedFields.length}/${Object.keys(TenderDataSchema.shape).length} fields`,
      );

      if (extractedFields.length === 0) {
        this.logger.warn('No data was extracted from the document');
      }

      return mergedData;
    } catch (error) {
      this.logger.error('Error during section-specific AI extraction', error);
      throw new Error(
        `Failed to extract tender data: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  private async extractSectionSafe(
    documentText: string,
    section: ExtractionSection,
  ): Promise<Partial<TenderData>> {
    try {
      return await this.extractSection(documentText, section);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Failed to extract "${section.name}": ${errorMessage}`);
      return this.createEmptySectionResult(section);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private createEmptySectionResult(
    section: ExtractionSection,
  ): Partial<TenderData> {
    const emptyResult: Partial<TenderData> = {};
    for (const field of section.fields) {
      emptyResult[field as keyof TenderData] = null as any;
    }
    return emptyResult;
  }

  private isDataUrl(content: string): boolean {
    return content.startsWith('data:');
  }

  private async extractSection(
    documentContent: string,
    section: ExtractionSection,
  ): Promise<Partial<TenderData>> {
    this.logger.log(`Extracting: ${section.name}`);

    const isFile = this.isDataUrl(documentContent);

    const promptText = this.buildSectionPromptText(section);

    let result;

    if (isFile) {
      // Use messages format with file content for PDFs
      result = await generateObject({
        model: this.model,
        schema: section.schema,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: promptText,
              },
              {
                type: 'file',
                data: documentContent,
                mediaType: 'application/pdf',
              },
            ],
          },
        ],
        temperature: 0.1,
        maxRetries: 0,
      });
    } else {
      // Use prompt format for text content
      const prompt = this.buildSectionPrompt(documentContent, section);
      result = await generateObject({
        model: this.model,
        schema: section.schema,
        prompt,
        temperature: 0.1,
        maxRetries: 0,
      });
    }

    const { object } = result;

    const extractedFields = Object.entries(object).filter(
      ([_, value]) => value != null,
    );
    this.logger.log(
      `Extracted ${extractedFields.length}/${section.fields.length} fields from "${section.name}"`,
    );

    return object as Partial<TenderData>;
  }

  private buildSectionPromptText(section: ExtractionSection): string {
    return `You are an AI specialized in extracting structured information from tender/procurement documents.

**YOUR TASK:**
Extract ONLY these specific fields from the attached PDF document: ${section.fields.join(', ')}

**SECTION: ${section.name}**
${section.description}

**CRITICAL RULES:**
1. Read the ENTIRE document carefully
2. Extract ONLY the ${section.fields.length} fields listed above
3. If a field is not found in the document, return it as null (not undefined, not empty string)
4. Return ALL ${section.fields.length} fields, even if null
5. Follow the exact schema structure for complex fields:
   - Arrays: Return as array of strings (e.g., ["item1", "item2"])
   - Objects: Return with proper structure (e.g., {name: "...", email: "..."})
   - Dates: Use ISO format (YYYY-MM-DD) or preserve original format
   - Numbers: Return as actual numbers, not strings

**EXAMPLES OF PROPER EXTRACTION:**
- If lotting info is "Single lot": Return {lotting: [{lotNumber: "1", title: "Single lot"}]}
- If lotting info is missing: Return {lotting: null}
- If multiple specifications: Return as array ["spec1", "spec2", "spec3"]
- If single specification: Return as array ["spec1"] OR as string "spec1" (both are valid)

**NOW EXTRACT:**
Extract the ${section.fields.length} fields (${section.fields.join(', ')}) and return in valid JSON format matching the schema. Include ALL fields, even if null.`;
  }

  private buildSectionPrompt(
    documentText: string,
    section: ExtractionSection,
  ): string {
    return `You are an AI specialized in extracting structured information from tender/procurement documents.

**YOUR TASK:**
Extract ONLY these specific fields from the document: ${section.fields.join(', ')}

**SECTION: ${section.name}**
${section.description}

**CRITICAL RULES:**
1. Read the ENTIRE document carefully
2. Extract ONLY the ${section.fields.length} fields listed above
3. If a field is not found in the document, return it as null (not undefined, not empty string)
4. Return ALL ${section.fields.length} fields, even if null
5. Follow the exact schema structure for complex fields:
   - Arrays: Return as array of strings (e.g., ["item1", "item2"])
   - Objects: Return with proper structure (e.g., {name: "...", email: "..."})
   - Dates: Use ISO format (YYYY-MM-DD) or preserve original format
   - Numbers: Return as actual numbers, not strings

**EXAMPLES OF PROPER EXTRACTION:**
- If lotting info is "Single lot": Return {lotting: [{lotNumber: "1", title: "Single lot"}]}
- If lotting info is missing: Return {lotting: null}
- If multiple specifications: Return as array ["spec1", "spec2", "spec3"]
- If single specification: Return as array ["spec1"] OR as string "spec1" (both are valid)

**DOCUMENT TEXT:**
${documentText}

**NOW EXTRACT:**
Extract the ${section.fields.length} fields (${section.fields.join(', ')}) and return in valid JSON format matching the schema. Include ALL fields, even if null.`;
  }

  private mergeExtractions(extractions: Partial<TenderData>[]): TenderData {
    const merged: any = {};
    const allFields = Object.keys(TenderDataSchema.shape);

    for (const field of allFields) {
      merged[field] = null;
    }

    for (const extraction of extractions) {
      for (const [key, value] of Object.entries(extraction)) {
        if (merged[key] === null && value !== null && value !== undefined) {
          merged[key] = value;
        }
      }
    }

    return merged as TenderData;
  }

  async testLLMconnection(): Promise<string> {
    const { text } = await generateText({
      model: this.model,
      prompt: 'What is OpenRouter?',
    });

    return text;
  }

  // ============ INSIGHTS METHODS ============

  /**
   * Get file content from an uploaded file using FilesService
   */
  async getUploadedFileContent(fileId: string, userId: string): Promise<string> {
    const file = await this.filesService.getFileById(fileId, userId);
    const buffer = await this.filesService.downloadFile(fileId, userId);

    const isPdf = file.mimeType === 'application/pdf';
    const isText = file.mimeType.startsWith('text/');

    if (isText) {
      return buffer.toString('utf-8');
    }

    if (isPdf) {
      const base64Data = buffer.toString('base64');
      return `data:application/pdf;base64,${base64Data}`;
    }

    throw new BadRequestException(
      'Unsupported file type. Please use a PDF or text file.',
    );
  }

  /**
   * Find insights from tender document
   */
  async findInsights(
    documentContent: string,
    focusAreas?: string[],
  ): Promise<InsightsResponse> {
    const startTime = Date.now();

    if (!documentContent || documentContent.trim().length === 0) {
      throw new BadRequestException('Document content cannot be empty');
    }

    const isFile = this.isDataUrl(documentContent);
    const processedContent = isFile
      ? documentContent
      : documentContent.length > this.MAX_DOCUMENT_LENGTH
        ? documentContent.substring(0, this.MAX_DOCUMENT_LENGTH) +
          '\n\n[Document truncated due to length]'
        : documentContent;

    this.logger.log('Starting insights extraction...');

    const insightsSchema = z.object({
      insights: z.array(
        z.object({
          category: z.string(),
          title: z.string(),
          description: z.string(),
          importance: z.enum(['critical', 'high', 'medium', 'low']),
          actionRequired: z.boolean().optional(),
          deadline: z.string().optional(),
          relatedSection: z.string().optional(),
        }),
      ),
      summary: z.string(),
      keyDeadlines: z.array(
        z.object({
          event: z.string(),
          date: z.string(),
          daysRemaining: z.number().optional(),
        }),
      ),
      riskFactors: z.array(
        z.object({
          risk: z.string(),
          severity: z.enum(['high', 'medium', 'low']),
          mitigation: z.string().optional(),
        }),
      ),
      opportunities: z.array(
        z.object({
          opportunity: z.string(),
          impact: z.enum(['high', 'medium', 'low']),
        }),
      ),
    });

    const focusAreasText = focusAreas?.length
      ? `\n\nFOCUS AREAS: Pay special attention to these areas: ${focusAreas.join(', ')}`
      : '';

    const promptText = `You are an expert tender analyst. Analyze the following tender document and extract key insights that would help a bidder make informed decisions.

ANALYZE FOR:
1. KEY INSIGHTS: Important points about the tender, requirements, and conditions
2. EXECUTIVE SUMMARY: A concise 2-3 sentence summary of the tender
3. KEY DEADLINES: All important dates and deadlines with calculated days remaining from today
4. RISK FACTORS: Potential risks in bidding/executing this tender
5. OPPORTUNITIES: Potential advantages or opportunities for bidders
${focusAreasText}

For each insight, categorize by type (budget, timeline, technical, legal, eligibility, etc.) and rate importance.

Today's date is: ${new Date().toISOString().split('T')[0]}

Be thorough but concise. Focus on actionable insights.`;

    try {
      let result;

      if (isFile) {
        result = await generateObject({
          model: this.model,
          schema: insightsSchema,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: promptText },
                {
                  type: 'file',
                  data: processedContent,
                  mediaType: 'application/pdf',
                },
              ],
            },
          ],
          temperature: 0.2,
          maxRetries: 2,
        });
      } else {
        result = await generateObject({
          model: this.model,
          schema: insightsSchema,
          prompt: `${promptText}\n\nDOCUMENT:\n${processedContent}`,
          temperature: 0.2,
          maxRetries: 2,
        });
      }

      const processingTime = Date.now() - startTime;
      this.logger.log(
        `Insights extraction completed in ${processingTime}ms. Found ${result.object.insights.length} insights.`,
      );

      return {
        ...result.object,
        metadata: {
          analysisDate: new Date().toISOString(),
          documentSource: isFile ? 'file' : 'text',
          model: 'mistralai/devstral-2512',
        },
      };
    } catch (error) {
      this.logger.error('Error during insights extraction', error);
      throw new BadRequestException(
        `Failed to extract insights: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Find insights from uploaded file
   */
  async findInsightsFromFile(
    file: Express.Multer.File,
    focusAreas?: string[],
  ): Promise<InsightsResponse> {
    const documentContent = await this.processFile(file);
    return this.findInsights(documentContent, focusAreas);
  }

  /**
   * Find insights from an already uploaded file (via fileId)
   */
  async findInsightsFromUploadedFile(
    fileId: string,
    userId: string,
    focusAreas?: string[],
  ): Promise<InsightsResponse> {
    const documentContent = await this.getUploadedFileContent(fileId, userId);
    return this.findInsights(documentContent, focusAreas);
  }

  // ============ DOCUMENT ANALYSIS METHODS ============

  /**
   * Comprehensive document analysis
   */
  async analyzeDocument(
    documentContent: string,
    analysisType: AnalysisType = AnalysisType.COMPREHENSIVE,
    customQuestions?: string[],
  ): Promise<DocumentAnalysis> {
    const startTime = Date.now();

    if (!documentContent || documentContent.trim().length === 0) {
      throw new BadRequestException('Document content cannot be empty');
    }

    const isFile = this.isDataUrl(documentContent);
    const processedContent = isFile
      ? documentContent
      : documentContent.length > this.MAX_DOCUMENT_LENGTH
        ? documentContent.substring(0, this.MAX_DOCUMENT_LENGTH) +
          '\n\n[Document truncated due to length]'
        : documentContent;

    this.logger.log(`Starting ${analysisType} document analysis...`);

    const analysisSchema = this.buildAnalysisSchema(
      analysisType,
      customQuestions,
    );
    const promptText = this.buildAnalysisPrompt(analysisType, customQuestions);

    try {
      let result;

      if (isFile) {
        result = await generateObject({
          model: this.model,
          schema: analysisSchema,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: promptText },
                {
                  type: 'file',
                  data: processedContent,
                  mediaType: 'application/pdf',
                },
              ],
            },
          ],
          temperature: 0.1,
          maxRetries: 2,
        });
      } else {
        result = await generateObject({
          model: this.model,
          schema: analysisSchema,
          prompt: `${promptText}\n\nDOCUMENT:\n${processedContent}`,
          temperature: 0.1,
          maxRetries: 2,
        });
      }

      const processingTime = Date.now() - startTime;
      this.logger.log(`Document analysis completed in ${processingTime}ms`);

      return {
        ...result.object,
        metadata: {
          analysisDate: new Date().toISOString(),
          analysisType,
          documentSource: isFile ? 'file' : 'text',
          model: 'mistralai/devstral-2512',
          processingTime,
        },
      } as DocumentAnalysis;
    } catch (error) {
      this.logger.error('Error during document analysis', error);
      throw new BadRequestException(
        `Failed to analyze document: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Analyze document from uploaded file
   */
  async analyzeDocumentFromFile(
    file: Express.Multer.File,
    analysisType?: AnalysisType,
    customQuestions?: string[],
  ): Promise<DocumentAnalysis> {
    const documentContent = await this.processFile(file);
    return this.analyzeDocument(documentContent, analysisType, customQuestions);
  }

  /**
   * Analyze document from an already uploaded file (via fileId)
   */
  async analyzeDocumentFromUploadedFile(
    fileId: string,
    userId: string,
    analysisType?: AnalysisType,
    customQuestions?: string[],
  ): Promise<DocumentAnalysis> {
    const documentContent = await this.getUploadedFileContent(fileId, userId);
    return this.analyzeDocument(documentContent, analysisType, customQuestions);
  }

  private buildAnalysisSchema(
    analysisType: AnalysisType,
    customQuestions?: string[],
  ): z.ZodObject<any> {
    const baseSchema = {
      documentType: z.string(),
      documentTitle: z.string(),
      issuingAuthority: z.string(),
      recommendations: z.array(
        z.object({
          area: z.string(),
          recommendation: z.string(),
          priority: z.enum(['high', 'medium', 'low']),
        }),
      ),
      warnings: z.array(
        z.object({
          type: z.string(),
          message: z.string(),
          severity: z.enum(['critical', 'warning', 'info']),
        }),
      ),
    };

    // Add analysis-type specific fields
    const additionalFields: Record<string, z.ZodTypeAny> = {};

    if (
      analysisType === AnalysisType.COMPREHENSIVE ||
      analysisType === AnalysisType.QUICK
    ) {
      additionalFields.sections = z.array(
        z.object({
          name: z.string(),
          content: z.string(),
          relevance: z.enum(['high', 'medium', 'low']),
          keyPoints: z.array(z.string()),
        }),
      );
      additionalFields.timeline = z.object({
        issueDate: z.string().optional(),
        submissionDeadline: z.string().optional(),
        openingDate: z.string().optional(),
        validityPeriod: z.string().optional(),
        projectDuration: z.string().optional(),
        milestones: z
          .array(
            z.object({
              milestone: z.string(),
              date: z.string().optional(),
              description: z.string().optional(),
            }),
          )
          .optional(),
      });
    }

    if (
      analysisType === AnalysisType.COMPREHENSIVE ||
      analysisType === AnalysisType.ELIGIBILITY
    ) {
      additionalFields.eligibilityChecklist = z.array(
        z.object({
          criterion: z.string(),
          description: z.string(),
          isMandatory: z.boolean(),
          documentationRequired: z.array(z.string()).optional(),
        }),
      );
    }

    if (
      analysisType === AnalysisType.COMPREHENSIVE ||
      analysisType === AnalysisType.TECHNICAL
    ) {
      additionalFields.technicalRequirements = z.array(
        z.object({
          requirement: z.string(),
          category: z.string(),
          priority: z.enum(['must-have', 'should-have', 'nice-to-have']),
          specifications: z.string().optional(),
        }),
      );
    }

    if (
      analysisType === AnalysisType.COMPREHENSIVE ||
      analysisType === AnalysisType.FINANCIAL
    ) {
      additionalFields.financialAnalysis = z.object({
        estimatedValue: z
          .object({
            amount: z.number(),
            currency: z.string(),
            formatted: z.string(),
          })
          .optional(),
        bidSecurity: z
          .object({
            required: z.boolean(),
            amount: z.number().optional(),
            currency: z.string().optional(),
            validityPeriod: z.string().optional(),
          })
          .optional(),
        performanceBond: z
          .object({
            required: z.boolean(),
            percentage: z.number().optional(),
            details: z.string().optional(),
          })
          .optional(),
        paymentTerms: z.array(z.string()).optional(),
        financialQualifications: z.array(z.string()).optional(),
      });
    }

    if (
      analysisType === AnalysisType.COMPREHENSIVE ||
      analysisType === AnalysisType.COMPLIANCE
    ) {
      additionalFields.complianceRequirements = z.array(
        z.object({
          requirement: z.string(),
          category: z.string(),
          isMandatory: z.boolean(),
          penalty: z.string().optional(),
        }),
      );
      additionalFields.submissionGuidelines = z.object({
        format: z.string().optional(),
        copies: z.string().optional(),
        language: z.string().optional(),
        submissionMethod: z.string().optional(),
        address: z.string().optional(),
        specialInstructions: z.array(z.string()).optional(),
      });
    }

    if (analysisType === AnalysisType.COMPREHENSIVE) {
      additionalFields.evaluation = z.object({
        method: z.string().optional(),
        criteria: z
          .array(
            z.object({
              criterion: z.string(),
              weight: z.string().optional(),
              description: z.string().optional(),
            }),
          )
          .optional(),
        minimumScore: z.string().optional(),
      });
    }

    if (customQuestions?.length) {
      additionalFields.customAnswers = z.array(
        z.object({
          question: z.string(),
          answer: z.string(),
          confidence: z.enum(['high', 'medium', 'low']),
          sourceSection: z.string().optional(),
        }),
      );
    }

    return z.object({
      ...baseSchema,
      ...additionalFields,
    });
  }

  private buildAnalysisPrompt(
    analysisType: AnalysisType,
    customQuestions?: string[],
  ): string {
    const basePrompt = `You are an expert tender document analyst. Analyze the provided tender document thoroughly.

ANALYSIS TYPE: ${analysisType.toUpperCase()}
Today's date: ${new Date().toISOString().split('T')[0]}

`;

    let specificInstructions = '';

    switch (analysisType) {
      case AnalysisType.COMPREHENSIVE:
        specificInstructions = `Perform a COMPREHENSIVE analysis covering:
1. DOCUMENT IDENTIFICATION: Identify document type, title, and issuing authority
2. KEY SECTIONS: Break down the document into logical sections with relevance ratings
3. TIMELINE: Extract all dates, deadlines, and milestones
4. ELIGIBILITY: List all eligibility criteria and required documentation
5. TECHNICAL REQUIREMENTS: Detail all technical specifications and requirements
6. FINANCIAL ANALYSIS: Budget, bid security, bonds, payment terms
7. COMPLIANCE: All compliance and submission requirements
8. EVALUATION: How bids will be evaluated
9. RECOMMENDATIONS: Strategic advice for potential bidders
10. WARNINGS: Critical issues or red flags`;
        break;

      case AnalysisType.QUICK:
        specificInstructions = `Perform a QUICK analysis focusing on:
1. Essential document identification
2. Key sections summary
3. Critical timeline and deadlines
4. Most important recommendations
5. Critical warnings only`;
        break;

      case AnalysisType.ELIGIBILITY:
        specificInstructions = `Focus on ELIGIBILITY ANALYSIS:
1. All eligibility criteria (mandatory and preferred)
2. Required documentation for each criterion
3. Recommendations on eligibility preparation
4. Warnings about common eligibility pitfalls`;
        break;

      case AnalysisType.TECHNICAL:
        specificInstructions = `Focus on TECHNICAL ANALYSIS:
1. All technical requirements and specifications
2. Categorize by must-have, should-have, nice-to-have
3. Technical qualifications needed
4. Recommendations on technical proposal
5. Warnings about technical compliance`;
        break;

      case AnalysisType.FINANCIAL:
        specificInstructions = `Focus on FINANCIAL ANALYSIS:
1. Estimated contract value
2. Bid security requirements
3. Performance bond requirements
4. Payment terms and conditions
5. Financial qualification requirements
6. Recommendations on financial proposal
7. Warnings about financial risks`;
        break;

      case AnalysisType.COMPLIANCE:
        specificInstructions = `Focus on COMPLIANCE ANALYSIS:
1. All compliance requirements
2. Submission guidelines and format
3. Required certifications and standards
4. Penalty clauses
5. Recommendations on compliance
6. Warnings about non-compliance risks`;
        break;
    }

    let customQuestionsPrompt = '';
    if (customQuestions?.length) {
      customQuestionsPrompt = `

CUSTOM QUESTIONS TO ANSWER:
${customQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}

For each custom question, provide a detailed answer with confidence level.`;
    }

    return (
      basePrompt +
      specificInstructions +
      customQuestionsPrompt +
      `

Provide accurate, actionable analysis. Be specific and thorough.`
    );
  }
}
