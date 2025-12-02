/**
 * Interface representing all extracted tender document information
 * Based on the 32-field tender document specification
 */
export interface TenderData {
  /** Tender metadata / identification */
  procuringEntityName?: string;
  tenderReferenceNumber?: string;
  tenderTitle?: string;

  dateOfIssue?: Date | string;
  deadlineForSubmission?: Date | string;
  tenderOpeningDate?: Date | string;

  submissionAddress?: string;

  contactDetails?:
    | {
        name?: string;
        email?: string;
        phone?: string;
        address?: string;
      }
    | string; // if extraction can't structure it

  /** Scope / Requirements */
  scopeOfWork?: string;

  // better than string: tenders often have multiple bullet points
  technicalSpecifications?: string[] | string;

  locationOfWork?: string;

  timeframe?:
    | {
        start?: Date | string;
        end?: Date | string;
        durationText?: string; // e.g. "6 Months"
      }
    | string;

  // money should not be a plain string
  estimatedBudget?:
    | {
        amount?: number;
        currency?: string;
        raw?: string; // raw extracted value
      }
    | string;

  // BoQ is NEVER a single string — make it structured
  billOfQuantities?:
    | Array<{
        item?: string;
        description?: string;
        quantity?: number;
        unit?: string;
        rate?: number;
        total?: number;
      }>
    | string;

  /** Eligibility, Compliance & Bidder Requirements */
  eligibilityCriteria?: string[] | string;

  // tenders list 5–15 documents
  requiredBidderDocumentation?: string[] | string;

  bidSecurity?:
    | {
        amount?: number;
        currency?: string;
        validity?: string;
        raw?: string;
      }
    | string;

  bidValidityPeriod?: string;

  currencyOfBid?: string;

  requiredSubmittals?: string[] | string;

  legalContractConditions?: string;

  /** Award & Evaluation Criteria */
  evaluationCriteria?: string[] | string;

  submissionRequirements?: string[] | string;

  lotting?:
    | string
    | Array<{
        lotNumber?: string;
        title?: string;
        description?: string;
      }>;

  /** Post-Award / Contractual Info */
  contractType?: string;

  paymentTerms?: string[] | string;

  performanceBonds?: string[] | string;

  subcontractingRules?: string;

  /** Administrative / Procedural Info */
  languageRequirement?: string;

  preBidMeetingDetails?:
    | {
        date?: Date | string;
        location?: string;
        attendanceRequired?: boolean;
        raw?: string;
      }
    | string;

  amendments?: string[] | string;

  tenderSubmissionLotNumber?: string;
}

