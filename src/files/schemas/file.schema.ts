import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type FileDocument = File & Document;

@Schema({ timestamps: true })
export class File {
  @Prop({ required: true })
  fileName: string;

  @Prop({ required: true })
  originalName: string;

  @Prop({ required: true })
  key: string; // R2 storage key

  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  size: number; // in bytes

  @Prop({ required: true })
  tenderId: string;

  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  businessId: string;

  @Prop()
  description?: string;

  @Prop()
  tags?: string[];

  @Prop({ default: false })
  isTrashed: boolean;

  @Prop()
  trashedAt?: Date;

  @Prop()
  restoredAt?: Date;

  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, any>;

  @Prop({ default: true })
  isActive: boolean;
}

export const FileSchema = SchemaFactory.createForClass(File);

// Indexes for efficient queries
FileSchema.index({ tenderId: 1, isTrashed: 1 });
FileSchema.index({ userId: 1, isTrashed: 1 });
FileSchema.index({ businessId: 1, isTrashed: 1 });
FileSchema.index({ key: 1 }, { unique: true });
FileSchema.index({ createdAt: -1 });

