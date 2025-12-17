import { Module } from '@nestjs/common';
import { TenderExtractionService } from './tender-extraction.service';
import { TenderExtractionController } from './tender-extraction.controller';
import { AuthModule } from '../auth/auth.module';
import { DoclingModule } from '../docling/docling.module';
import { FilesModule } from '../files/files.module';

@Module({
  imports: [AuthModule, DoclingModule, FilesModule],
  controllers: [TenderExtractionController],
  providers: [TenderExtractionService],
  exports: [TenderExtractionService],
})
export class TenderExtractionModule {}

