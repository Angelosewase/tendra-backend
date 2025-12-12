import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, query, body, headers } = req;
    const startTime = Date.now();
    const userAgent = headers['user-agent'] || '';
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    // Mask sensitive headers
    const maskedHeaders = { ...headers };
    if (maskedHeaders.authorization) {
      maskedHeaders.authorization = 'Bearer ***';
    }
    if (maskedHeaders.cookie) {
      maskedHeaders.cookie = '***';
    }

    // Log request
    this.logger.log(
      `→ ${method} ${originalUrl} | IP: ${ip} | User-Agent: ${userAgent}`,
    );
    
    if (query && Object.keys(query).length > 0) {
      this.logger.debug(`Query params: ${JSON.stringify(query)}`);
    }
    
    if (body && typeof body === 'object' && Object.keys(body).length > 0 && !originalUrl.includes('/password/reset')) {
      // Mask sensitive fields in body
      const maskedBody = { ...body };
      if (maskedBody.password) {
        maskedBody.password = '***';
      }
      if (maskedBody.oldPassword) {
        maskedBody.oldPassword = '***';
      }
      if (maskedBody.newPassword) {
        maskedBody.newPassword = '***';
      }
      if (maskedBody.token) {
        maskedBody.token = '***';
      }
      if (maskedBody.otp) {
        maskedBody.otp = '***';
      }
      this.logger.debug(`Body: ${JSON.stringify(maskedBody)}`);
    }

    // Capture response
    const originalSend = res.send;
    const logger = this.logger;
    
    res.send = function (responseBody) {
      const responseTime = Date.now() - startTime;
      const statusCode = res.statusCode;

      // Log response
      const logMessage = `← ${method} ${originalUrl} | ${statusCode} | ${responseTime}ms`;
      
      if (statusCode >= 400) {
        logger.error(logMessage);
        if (responseBody) {
          try {
            const parsedBody = typeof responseBody === 'string' ? JSON.parse(responseBody) : responseBody;
            logger.error(`Error response: ${JSON.stringify(parsedBody)}`);
          } catch (e) {
            logger.error(`Error response: ${responseBody}`);
          }
        }
      } else {
        logger.log(logMessage);
      }

      return originalSend.call(this, responseBody);
    };

    next();
  }
}

