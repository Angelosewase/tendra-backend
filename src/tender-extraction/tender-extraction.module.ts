import { Module } from '@nestjs/common';
import { TenderExtractionService } from './tender-extraction.service';
import { TenderExtractionController } from './tender-extraction.controller';
import { AuthModule } from '../auth/auth.module';
import { DoclingModule } from '../docling/docling.module';

@Module({
  imports: [AuthModule, DoclingModule],
  controllers: [TenderExtractionController],
  providers: [TenderExtractionService],
  exports: [TenderExtractionService],
})
export class TenderExtractionModule {}

