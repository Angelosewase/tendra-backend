import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ConvertDocumentResponse {
  document: {
    filename: string;
    md_content?: string;
    json_content?: any;
    html_content?: string;
    text_content?: string;
  };
  status: 'pending' | 'started' | 'failure' | 'success' | 'partial_success' | 'skipped';
  errors: Array<{
    component_type: string;
    module_name: string;
    error_message: string;
  }>;
  processing_time: number;
}

@Injectable()
export class DoclingService {
  private readonly logger = new Logger(DoclingService.name);
  private readonly apiUrl: string;
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.apiUrl = this.configService.get<string>('DOCLING_API_URL') || 'http://localhost:8080';
    this.apiKey = this.configService.get<string>('DOCLING_API_KEY') || '';

    if (!this.apiKey) {
      this.logger.warn(
        'Docling API key not found. Please set DOCLING_API_KEY environment variable.',
      );
    }
  }

  /**
   * Convert a file buffer to Markdown/MDX
   * @param fileBuffer - File buffer (PDF, DOCX, etc.)
   * @param filename - Original filename
   * @returns Markdown content string
   */
  async convertToMdx(fileBuffer: Buffer, filename: string): Promise<string> {
    const url = `${this.apiUrl}/v1/convert/file`;

    try {
      this.logger.log(`Converting file "${filename}" to markdown via Docling API...`);

      const formData = new FormData();
      const blob = new Blob([new Uint8Array(fileBuffer)]);
      formData.append('files', blob, filename);
      formData.append('to_formats', 'md');
      formData.append('do_ocr', 'true');
      formData.append('image_export_mode', 'embedded');

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'X-API-Key': this.apiKey,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`Docling API error: ${errorText}`);
        throw new HttpException(
          `Docling API error: ${errorText}`,
          response.status,
        );
      }

      const result: ConvertDocumentResponse = await response.json();
      
      if (result.status === 'failure') {
        const errorMessages = result.errors?.map(e => e.error_message).join(', ') || 'Unknown error';
        throw new HttpException(
          `Document conversion failed: ${errorMessages}`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      const mdContent = result.document?.md_content;
      
      if (!mdContent) {
        throw new HttpException(
          'No markdown content returned from conversion',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      this.logger.log(`Document converted successfully in ${result.processing_time}s`);
      return mdContent;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error(`Error converting document: ${error.message}`, error);
      throw new HttpException(
        `Failed to convert document: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
