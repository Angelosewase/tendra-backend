import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface TaskStatusResponse {
  task_id: string;
  task_type: string;
  task_status: string;
  task_position?: number | null;
  task_meta?: {
    num_docs: number;
    num_processed: number;
    num_succeeded: number;
    num_failed: number;
  } | null;
}

interface ConvertDocumentResponse {
  document: {
    filename: string;
    md_content?: string;
    json_content?: any;
    html_content?: string;
    text_content?: string;
  };
  status:
    | 'pending'
    | 'started'
    | 'failure'
    | 'success'
    | 'partial_success'
    | 'skipped';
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
  private readonly pollIntervalMs = 5000;
  private readonly maxPollAttempts = 300;
  private readonly maxRetries = 3;

  constructor(private configService: ConfigService) {
    this.apiUrl =
      this.configService.get<string>('DOCLING_API_URL') ||
      'http://localhost:8080';
    this.apiKey = this.configService.get<string>('DOCLING_API_KEY') || '';

    if (!this.apiKey) {
      this.logger.warn(
        'Docling API key not found. Please set DOCLING_API_KEY environment variable.',
      );
    }
  }

  /**
   * Convert a file buffer to Markdown/MDX using async conversion
   */
  async convertToMdx(fileBuffer: Buffer, filename: string): Promise<string> {
    // Step 1: Start async conversion
    const taskId = await this.startAsyncConversion(fileBuffer, filename);
    this.logger.log(`Async conversion started. Task ID: ${taskId}`);

    // Step 2: Poll for completion
    await this.pollUntilComplete(taskId);
    this.logger.log(`Task ${taskId} completed. Fetching result...`);

    // Step 3: Get the result
    const mdContent = await this.getConversionResult(taskId);
    return mdContent;
  }

  /**
   * Start async file conversion
   * POST /v1/convert/file/async
   */
  private async startAsyncConversion(
    fileBuffer: Buffer,
    filename: string,
  ): Promise<string> {
    const url = `${this.apiUrl}/v1/convert/file/async`;

    this.logger.log(`Starting async conversion for "${filename}"...`);

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(fileBuffer)]);
    formData.append('files', blob, filename);
    formData.append('to_formats', 'md');
    formData.append('do_ocr', 'false');
    formData.append('image_export_mode', 'embedded');

    const response = await this.fetchWithRetry(url, {
      method: 'POST',
      headers: {
        'X-API-Key': this.apiKey,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`Failed to start async conversion: ${errorText}`);
      throw new HttpException(
        `Failed to start conversion: ${errorText}`,
        response.status,
      );
    }

    const result: TaskStatusResponse = await response.json();

    if (!result.task_id) {
      throw new HttpException(
        'No task_id returned from async conversion',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return result.task_id;
  }

  /**
   * Poll task status until complete
   * GET /v1/status/poll/{task_id}
   */
  private async pollUntilComplete(taskId: string): Promise<void> {
    const url = `${this.apiUrl}/v1/status/poll/${taskId}`;
    let attempts = 0;
    let consecutiveErrors = 0;

    while (attempts < this.maxPollAttempts) {
      attempts++;

      try {
        const response = await this.fetchWithRetry(url, {
          method: 'GET',
          headers: {
            'X-API-Key': this.apiKey,
          },
        });

        if (!response.ok) {
          this.logger.warn(`Poll returned ${response.status}, will retry...`);
          consecutiveErrors++;
          if (consecutiveErrors >= 5) {
            throw new HttpException(
              `Too many consecutive poll errors`,
              HttpStatus.BAD_GATEWAY,
            );
          }
          await this.delay(this.pollIntervalMs);
          continue;
        }

        consecutiveErrors = 0;
        const status: TaskStatusResponse = await response.json();
        const taskStatus = status.task_status.toLowerCase();

        this.logger.debug(
          `Task ${taskId} status: ${taskStatus} (attempt ${attempts})`,
        );

        if (taskStatus === 'success' || taskStatus === 'completed') {
          return;
        }

        if (taskStatus === 'failure' || taskStatus === 'failed') {
          throw new HttpException(
            `Document conversion failed. Task status: ${status.task_status}`,
            HttpStatus.UNPROCESSABLE_ENTITY,
          );
        }
      } catch (error) {
        // If it's our own HttpException, rethrow it
        if (error instanceof HttpException) {
          throw error;
        }

        // Network error - log and continue polling
        this.logger.warn(
          `Poll attempt ${attempts} failed: ${error.message}, retrying...`,
        );
        consecutiveErrors++;
        if (consecutiveErrors >= 10) {
          throw new HttpException(
            `Too many consecutive network errors during polling`,
            HttpStatus.BAD_GATEWAY,
          );
        }
      }

      await this.delay(this.pollIntervalMs);
    }

    throw new HttpException(
      `Conversion timed out after ${this.maxPollAttempts} poll attempts`,
      HttpStatus.GATEWAY_TIMEOUT,
    );
  }

  /**
   * Get conversion result
   * GET /v1/result/{task_id}
   */
  private async getConversionResult(taskId: string): Promise<string> {
    const url = `${this.apiUrl}/v1/result/${taskId}`;

    const response = await this.fetchWithRetry(url, {
      method: 'GET',
      headers: {
        'X-API-Key': this.apiKey,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`Failed to get conversion result: ${errorText}`);
      throw new HttpException(
        `Failed to get conversion result: ${errorText}`,
        response.status,
      );
    }

    const result: ConvertDocumentResponse = await response.json();

    if (result.status === 'failure') {
      const errorMessages =
        result.errors?.map((e) => e.error_message).join(', ') ||
        'Unknown error';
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

    this.logger.log(
      `Document converted successfully in ${result.processing_time}s`,
    );
    return mdContent;
  }

  /**
   * Fetch with automatic retry on network errors
   */
  private async fetchWithRetry(
    url: string,
    options: RequestInit,
    retries = this.maxRetries,
  ): Promise<Response> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fetch(url, options);
      } catch (error) {
        lastError = error;
        this.logger.warn(
          `Fetch attempt ${attempt + 1}/${retries + 1} failed: ${error.message}`,
        );
        if (attempt < retries) {
          await this.delay(1000 * (attempt + 1)); // Exponential backoff
        }
      }
    }

    throw lastError;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
