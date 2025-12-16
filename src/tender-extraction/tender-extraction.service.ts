import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateObject, generateText } from 'ai';
import { z } from 'zod';
import { TenderData } from './interfaces/tender-data.interface';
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
}
