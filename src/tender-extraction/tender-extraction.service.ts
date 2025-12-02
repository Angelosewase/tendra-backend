import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import { TenderData } from './interfaces/tender-data.interface';

// Zod schema for structured output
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

@Injectable()
export class TenderExtractionService {
  private readonly logger = new Logger(TenderExtractionService.name);
  private readonly model;

  constructor(private configService: ConfigService) {
    // Initialize Google Gemini model
    // Check for API key in both possible environment variable names
    const apiKey =
      this.configService.get<string>('GOOGLE_GENERATIVE_AI_API_KEY') ||
      this.configService.get<string>('GOOGLE_AI_API_KEY');

    if (!apiKey) {
      this.logger.warn(
        'Google Generative AI API key not found. Please set GOOGLE_GENERATIVE_AI_API_KEY or GOOGLE_AI_API_KEY environment variable. Tender extraction will not work without it.',
      );
    }

    // Create Google provider with API key
    const googleProvider = createGoogleGenerativeAI({
      apiKey: apiKey || undefined,
    });

    this.model = googleProvider('gemini-2.5-flash');
  }

  /**
   * Extract tender information from document text using AI
   */
  async extractTenderData(documentText: string): Promise<TenderData> {
    if (!documentText || documentText.trim().length === 0) {
      throw new Error('Document text cannot be empty');
    }

    const prompt = this.buildExtractionPrompt(documentText);

    try {
      this.logger.log('Starting AI extraction for tender document...');

      const { object } = await generateObject({
        model: this.model,
        schema: TenderDataSchema,
        prompt,
        temperature: 0.1, // Lower temperature for more consistent extraction
      });

      this.logger.log('Successfully extracted tender data');
      return object as TenderData;
    } catch (error) {
      this.logger.error('Error during AI extraction', error);
      throw new Error(
        `Failed to extract tender data: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Build the prompt for AI extraction
   */
  private buildExtractionPrompt(documentText: string): string {
    return `You are an expert at extracting structured information from tender documents. Analyze the following tender document text and extract all relevant information according to the 32-field specification.

Extract the following information:

**Tender metadata / identification:**
1. Procuring entity / Issuing organisation name
2. Tender reference number / Tender ID / Tender code
3. Tender title / name
4. Date of issue / publication date
5. Deadline for submission / Closing date & time
6. Tender opening date & time (if specified)
7. Submission address / method / instructions (physical address, e-submission portal, email, etc.)
8. Contact / Clarification details (contact person, email/phone, address)

**Scope / Requirements:**
9. Scope of Work (SOW) / Description of Goods / Services / Works required
10. Technical specifications / Requirements / Performance criteria / Quality standards
11. Location(s) of work / Delivery location / Site address (if relevant)
12. Timeframe / Delivery schedule / Contract duration / Deadlines / Milestones
13. Estimated budget / Estimated cost / Currency
14. Bill of Quantities (BoQ) or pricing schedule (if applicable) — itemized list of goods/works/services

**Eligibility, Compliance & Bidder Requirements:**
15. Eligibility criteria / Pre-qualification criteria
16. Required bidder documentation (e.g. registration certificate, licenses, financial statements, compliance forms, guaranties, etc.)
17. Bid security / Bid bond / Guarantee requirements (amount, validity period, form)
18. Bid validity period (how long the bid must remain valid)
19. Currency of bid / Payment terms / Pricing terms
20. Any required submittals / templates / annexes / forms (e.g. bid form, annex questionnaire, confidentiality statement)
21. Legal / Contract conditions / Terms & Conditions / General Conditions of Contract (GCC) / Legal clauses

**Award & Evaluation Criteria:**
22. Evaluation criteria / Method of evaluation / Weighting of criteria (price, quality, technical, delivery time, etc.)
23. Submission requirements (what must be submitted, number of copies, format, language, etc.)
24. Lotting / Multiple lots / Option to bid for parts / Division of contract (if applicable)

**Post-Award / Contractual Info (if included in tender):**
25. Contract type (lump-sum, unit price, schedule of rates, etc.)
26. Payment terms & schedule / Payment milestones / Invoicing details (if indicated)
27. Performance bonds / Insurances / Guarantees required (if any)
28. Subcontracting rules / Use of subcontractors (if allowed) / Subcontractor details requirements

**Administrative / Procedural Info:**
29. Language requirement for bid submission
30. Pre-bid meeting details (date/time/venue) or site visit instructions (if any)
31. Amendments / Addenda / Clarifications (if any) and their dates/contents
32. Tender submission lot number or lot details (if multi-lot tender)

**Instructions:**
- Extract only information that is explicitly stated or clearly implied in the document
- If a field is not found, leave it as null/undefined
- For dates, extract as ISO date strings (YYYY-MM-DD) or preserve the original format
- Structure data when possible:
  * Contact details: Extract as object with name, email, phone, address fields if available, otherwise as string
  * Technical specifications: Extract as array of strings (one per bullet point/specification)
  * Timeframe: Extract as object with start, end (dates), and durationText if available
  * Estimated budget: Extract as object with amount (number), currency, and raw (original text) if available
  * Bill of Quantities: Extract as array of objects with item, description, quantity, unit, rate, total
  * Eligibility criteria, required documentation, submittals, evaluation criteria, submission requirements, amendments: Extract as arrays of strings when multiple items exist
  * Bid security: Extract as object with amount, currency, validity, and raw if available
  * Lotting: Extract as array of objects with lotNumber, title, description for multi-lot tenders
  * Payment terms, performance bonds: Extract as arrays of strings when multiple items exist
  * Pre-bid meeting: Extract as object with date, location, attendanceRequired, and raw if available
- If structured extraction is not possible, fall back to string format
- Be thorough but accurate - do not make assumptions beyond what the document states

**Document Text:**
${documentText}

Now extract all the information and return it in the structured format.`;
  }
}

