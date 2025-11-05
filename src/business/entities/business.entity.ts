// src/business/schemas/business.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BusinessDocument = Business & Document;

export enum DocumentType {
  REGISTRATION = 'registration',
  TAX = 'tax',
  LICENSE = 'license',
  INSURANCE = 'insurance',
  CERTIFICATION = 'certification',
  FINANCIAL_STATEMENT = 'financial_statement',
  ID = 'id',
  OTHER = 'other',
}

@Schema({
  _id: true,
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
})
export class FileMeta {
  @Prop({ required: true }) filename: string;
  @Prop({ required: true }) key: string;
  @Prop() mimeType?: string;
  @Prop() size?: number;
  @Prop({ default: Date.now }) uploadedAt?: Date;
  @Prop() expiresAt?: Date;
  @Prop({ enum: DocumentType, default: DocumentType.OTHER })
  type?: DocumentType;
  @Prop() notes?: string;
}

export const FileMetaSchema = SchemaFactory.createForClass(FileMeta);

@Schema()
export class Employee {
  @Prop({ required: true }) name: string;
  @Prop() role?: string;
  @Prop() contactEmail?: string;
  @Prop() contactPhone?: string;
  @Prop({ type: FileMetaSchema }) idDocument?: FileMeta;
}

export const EmployeeSchema = SchemaFactory.createForClass(Employee);

@Schema()
export class Asset {
  @Prop({ required: true }) name: string;
  @Prop() description?: string;
  @Prop() value?: number;
  @Prop() acquiredAt?: Date;
  @Prop() serialNumber?: string;
}

export const AssetSchema = SchemaFactory.createForClass(Asset);

@Schema()
export class PastProject {
  @Prop({ required: true }) name: string;
  @Prop() client?: string;
  @Prop() contractValue?: number;
  @Prop() startDate?: Date;
  @Prop() endDate?: Date;
  @Prop() referenceUrl?: string;
  @Prop() completionCertificate?: FileMeta;
}

export const PastProjectSchema = SchemaFactory.createForClass(PastProject);

@Schema()
export class FinancialStatementMeta {
  @Prop() year?: number;
  @Prop({ type: FileMetaSchema }) file?: FileMeta;
  @Prop() revenue?: number;
  @Prop() netIncome?: number;
  @Prop() totalAssets?: number;
  @Prop() totalLiabilities?: number;
}

export const FinancialStatementMetaSchema = SchemaFactory.createForClass(
  FinancialStatementMeta,
);

@Schema()
export class Financials {
  @Prop() bankName?: string;
  @Prop() bankAccountNumber?: string;
  @Prop() bankLetter?: FileMeta;
  @Prop({ type: [FinancialStatementMetaSchema], default: [] })
  statements?: FinancialStatementMeta[];
  @Prop({ default: [] }) creditReferences?: string[]; // external references
}

export const FinancialsSchema = SchemaFactory.createForClass(Financials);

@Schema()
export class Contact {
  @Prop() phone?: string;
  @Prop() email?: string;
  @Prop() address?: string;
  @Prop() website?: string;
}

export const ContactSchema = SchemaFactory.createForClass(Contact);

@Schema()
export class Director {
  @Prop({ required: true }) name: string;
  @Prop() position?: string;
  @Prop() idNumber?: string;
  @Prop() nationality?: string;
}

export const DirectorSchema = SchemaFactory.createForClass(Director);

@Schema()
export class Shareholder {
  @Prop({ required: true }) name: string;
  @Prop() percentage?: string;
}

export const ShareholderSchema = SchemaFactory.createForClass(Shareholder);

@Schema()
export class BankingInfo {
  @Prop() bankName?: string;
  @Prop() accountName?: string;
  @Prop() accountNumber?: string;
  @Prop() branch?: string;
  @Prop() swiftCode?: string;
}

export const BankingInfoSchema = SchemaFactory.createForClass(BankingInfo);

@Schema()
export class Business {
  @Prop({ required: true, trim: true }) name: string;
  @Prop() tradingName?: string;

  @Prop({ unique: true, sparse: true, index: true })
  registrationNumber?: string;
  @Prop() registrationDate?: Date;
  @Prop() businessType?: string;
  @Prop({ index: true }) taxId?: string;
  @Prop() taxIdentificationNumber?: string;

  @Prop() industry?: string;
  @Prop() description?: string;

  // Address fields
  @Prop() addressLine1?: string;
  @Prop() addressLine2?: string;
  @Prop() city?: string;
  @Prop() region?: string;
  @Prop() postalCode?: string;
  @Prop() country?: string;

  // Contact
  @Prop({ type: ContactSchema }) contact?: Contact;
  @Prop() email?: string;
  @Prop() phoneNumber?: string;
  @Prop() website?: string;

  // Ownership
  @Prop() ownershipType?: string;
  @Prop() numberOfEmployees?: string;
  @Prop({ type: [DirectorSchema], default: [] }) directors?: Director[];
  @Prop({ type: [ShareholderSchema], default: [] }) shareholders?: Shareholder[];

  // Licensing
  @Prop() businessLicenseNumber?: string;
  @Prop() businessLicenseExpiry?: Date;

  // Banking
  @Prop({ type: BankingInfoSchema }) bankingInfo?: BankingInfo;

  // Business Capacity
  @Prop() annualTurnover?: string;
  @Prop() yearsInOperation?: string;
  @Prop() mainClients?: string;
  @Prop() coreCompetencies?: string;

  // Verification
  @Prop({ default: 'pending' }) verificationStatus?: string;

  @Prop() logoUrl?: string;
  @Prop({ type: [FileMetaSchema], default: [] }) documents: FileMeta[];
  @Prop({ type: FinancialsSchema }) financials?: Financials;
  @Prop({ type: [EmployeeSchema], default: [] }) employees?: Employee[];
  @Prop({ type: [AssetSchema], default: [] }) assets?: Asset[];
  @Prop({ type: [PastProjectSchema], default: [] })
  pastProjects?: PastProject[];
  @Prop({ type: Types.ObjectId, ref: 'User' }) owner?: Types.ObjectId;
  @Prop({ default: true }) isActive?: boolean;
  @Prop() tags?: string[];
}

export const BusinessSchema = SchemaFactory.createForClass(Business);

BusinessSchema.virtual('complianceScore').get(function (this: any) {
  const requiredTypes = [
    DocumentType.REGISTRATION,
    DocumentType.TAX,
    DocumentType.LICENSE,
    DocumentType.INSURANCE,
  ];

  const docs: FileMeta[] = this.documents || [];
  if (!docs.length) return 0;

  let score = 0;
  const perType = 100 / requiredTypes.length;

  for (const type of requiredTypes) {
    const doc = docs.find((d) => d.type === type);
    if (!doc) continue;
    score += perType / 2;
    if (!doc.expiresAt) {
      score += perType / 2;
    } else if (new Date(doc.expiresAt) > new Date()) {
      score += perType / 2;
    }
  }
  return Math.min(100, Math.round(score));
});

BusinessSchema.methods.hasExpiringDocuments = function (days = 30) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return (this.documents || []).filter(
    (d: any) => d.expiresAt && new Date(d.expiresAt) <= cutoff,
  );
};

// Indexes
BusinessSchema.index({ name: 'text', industry: 1 });
