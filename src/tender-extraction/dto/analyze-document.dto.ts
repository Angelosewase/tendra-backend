import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum, IsArray } from 'class-validator';

export enum AnalysisType {
  COMPREHENSIVE = 'comprehensive',
  QUICK = 'quick',
  ELIGIBILITY = 'eligibility',
  TECHNICAL = 'technical',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
}

export class AnalyzeDocumentDto {
  @ApiPropertyOptional({
    description: 'Text content of the tender document (use this OR fileId)',
    example: 'Tender document text content...',
  })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional({
    description: 'ID of an already uploaded file (use this OR text)',
    example: '507f1f77bcf86cd799439011',
  })
  @IsOptional()
  @IsString()
  fileId?: string;

  @ApiPropertyOptional({
    description: 'Type of analysis to perform',
    enum: AnalysisType,
    default: AnalysisType.COMPREHENSIVE,
  })
  @IsOptional()
  @IsEnum(AnalysisType)
  analysisType?: AnalysisType;

  @ApiPropertyOptional({
    description: 'Custom questions to answer about the document',
    example: ['What is the estimated budget?', 'What are the eligibility criteria?'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customQuestions?: string[];
}

export interface DocumentSection {
  name: string;
  content: string;
  relevance: 'high' | 'medium' | 'low';
  keyPoints: string[];
}

export interface EligibilityCheck {
  criterion: string;
  description: string;
  isMandatory: boolean;
  documentationRequired?: string[];
}

export interface TechnicalRequirement {
  requirement: string;
  category: string;
  priority: 'must-have' | 'should-have' | 'nice-to-have';
  specifications?: string;
}

export interface FinancialAnalysis {
  estimatedValue?: {
    amount: number;
    currency: string;
    formatted: string;
  };
  bidSecurity?: {
    required: boolean;
    amount?: number;
    currency?: string;
    validityPeriod?: string;
  };
  performanceBond?: {
    required: boolean;
    percentage?: number;
    details?: string;
  };
  paymentTerms?: string[];
  financialQualifications?: string[];
}

export interface ComplianceRequirement {
  requirement: string;
  category: string;
  isMandatory: boolean;
  penalty?: string;
}

export interface QuestionAnswer {
  question: string;
  answer: string;
  confidence: 'high' | 'medium' | 'low';
  sourceSection?: string;
}

export interface DocumentAnalysis {
  documentType: string;
  documentTitle: string;
  issuingAuthority: string;
  
  sections: DocumentSection[];
  
  eligibilityChecklist: EligibilityCheck[];
  technicalRequirements: TechnicalRequirement[];
  financialAnalysis: FinancialAnalysis;
  complianceRequirements: ComplianceRequirement[];
  
  timeline: {
    issueDate?: string;
    submissionDeadline?: string;
    openingDate?: string;
    validityPeriod?: string;
    projectDuration?: string;
    milestones?: Array<{
      milestone: string;
      date?: string;
      description?: string;
    }>;
  };
  
  submissionGuidelines: {
    format?: string;
    copies?: string;
    language?: string;
    submissionMethod?: string;
    address?: string;
    specialInstructions?: string[];
  };
  
  evaluation: {
    method?: string;
    criteria?: Array<{
      criterion: string;
      weight?: string;
      description?: string;
    }>;
    minimumScore?: string;
  };
  
  customAnswers?: QuestionAnswer[];
  
  recommendations: Array<{
    area: string;
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  
  warnings: Array<{
    type: string;
    message: string;
    severity: 'critical' | 'warning' | 'info';
  }>;
  
  metadata: {
    analysisDate: string;
    analysisType: AnalysisType;
    documentSource: 'text' | 'file' | 'uploaded';
    model?: string;
    processingTime?: number;
  };
}

export class AnalyzeDocumentResponseDto implements DocumentAnalysis {
  @ApiProperty({ description: 'Type of the document' })
  documentType: string;

  @ApiProperty({ description: 'Title of the tender document' })
  documentTitle: string;

  @ApiProperty({ description: 'Issuing authority/organization' })
  issuingAuthority: string;

  @ApiProperty({ description: 'Document sections with analysis', type: 'array' })
  sections: DocumentSection[];

  @ApiProperty({ description: 'Eligibility checklist', type: 'array' })
  eligibilityChecklist: EligibilityCheck[];

  @ApiProperty({ description: 'Technical requirements breakdown', type: 'array' })
  technicalRequirements: TechnicalRequirement[];

  @ApiProperty({ description: 'Financial analysis summary' })
  financialAnalysis: FinancialAnalysis;

  @ApiProperty({ description: 'Compliance requirements', type: 'array' })
  complianceRequirements: ComplianceRequirement[];

  @ApiProperty({ description: 'Timeline information' })
  timeline: {
    issueDate?: string;
    submissionDeadline?: string;
    openingDate?: string;
    validityPeriod?: string;
    projectDuration?: string;
    milestones?: Array<{
      milestone: string;
      date?: string;
      description?: string;
    }>;
  };

  @ApiProperty({ description: 'Submission guidelines' })
  submissionGuidelines: {
    format?: string;
    copies?: string;
    language?: string;
    submissionMethod?: string;
    address?: string;
    specialInstructions?: string[];
  };

  @ApiProperty({ description: 'Evaluation criteria and method' })
  evaluation: {
    method?: string;
    criteria?: Array<{
      criterion: string;
      weight?: string;
      description?: string;
    }>;
    minimumScore?: string;
  };

  @ApiPropertyOptional({ description: 'Answers to custom questions', type: 'array' })
  customAnswers?: QuestionAnswer[];

  @ApiProperty({ description: 'Recommendations based on analysis', type: 'array' })
  recommendations: Array<{
    area: string;
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
  }>;

  @ApiProperty({ description: 'Warnings and important notices', type: 'array' })
  warnings: Array<{
    type: string;
    message: string;
    severity: 'critical' | 'warning' | 'info';
  }>;

  @ApiProperty({ description: 'Analysis metadata' })
  metadata: {
    analysisDate: string;
    analysisType: AnalysisType;
    documentSource: 'text' | 'file' | 'uploaded';
    model?: string;
    processingTime?: number;
  };
}

