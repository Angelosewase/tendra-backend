import { MailerService } from '@nestjs-modules/mailer';
import { Injectable, Logger } from '@nestjs/common';

export interface WelcomeEmailData {
  name: string;
  email: string;
  loginUrl?: string;
}

export interface OtpEmailData {
  name: string;
  email: string;
  otp: string;
  expiryMinutes?: number;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private mailerService: MailerService) {}

  async sendWelcomeEmail(data: WelcomeEmailData): Promise<boolean> {
    try {
      await this.mailerService.sendMail({
        to: data.email,
        subject: 'Welcome to Our Platform! 🎉',
        template: 'welcome',
        context: {
          name: data.name,
          email: data.email,
          loginUrl: data.loginUrl || process.env.APP_URL,
          formatDate: new Date().toLocaleString(),
        },
      });

      this.logger.log(`Welcome email sent successfully to ${data.email}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send welcome email to ${data.email}:`,
        error,
      );
      throw error;
    }
  }

  async sendForgotPasswordOtp(data: OtpEmailData): Promise<boolean> {
    try {
      await this.mailerService.sendMail({
        to: data.email,
        subject: 'Password Reset - OTP Code',
        template: 'forgot-password-otp',
        context: {
          name: data.name,
          otp: data.otp,
          expiryMinutes: data.expiryMinutes || 10,
        },
      });

      this.logger.log(`Forgot password OTP sent successfully to ${data.email}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send forgot password OTP to ${data.email}:`,
        error,
      );
      throw error;
    }
  }

  async sendSignInOtp(data: OtpEmailData): Promise<boolean> {
    try {
      await this.mailerService.sendMail({
        to: data.email,
        subject: 'Sign In - OTP Code',
        template: 'signin-otp',
        context: {
          name: data.name,
          otp: data.otp,
          expiryMinutes: data.expiryMinutes || 10,
          formatDate: new Date().toLocaleString(),
        },
      });

      this.logger.log(`Sign-in OTP sent successfully to ${data.email}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send sign-in OTP to ${data.email}:`, error);
      throw error;
    }
  }
}
