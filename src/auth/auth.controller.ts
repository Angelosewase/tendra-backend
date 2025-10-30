import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService, UserI } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { SendLoginOtpDto } from './dto/send-login-otp.dto';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto';
import { SendPasswordResetDto } from './dto/send-password-reset.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { AuthResponse } from './interfaces/auth-response.interface';
import { Public } from './decorators/public.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import * as userSchema from './schemas/user.schema';
import { CurrentUser } from './decorators/current-user.decorator';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates a new user account with the provided information. The password is automatically hashed before storage.',
  })
  @ApiResponse({
    status: 201,
    description: 'User successfully registered',
    schema: {
      type: 'object',
      properties: {
        access_token: {
          type: 'string',
          description: 'JWT access token for authentication',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        },
        user: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Unique user identifier',
              example: '507f1f77bcf86cd799439011',
            },
            email: {
              type: 'string',
              description: 'User email address',
              example: 'user@example.com',
            },
            firstName: {
              type: 'string',
              description: 'User first name',
              example: 'John',
            },
            lastName: {
              type: 'string',
              description: 'User last name',
              example: 'Doe',
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation errors or user already exists',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'array',
          items: { type: 'string' },
          example: ['User with this email already exists'],
        },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
  })
  @ApiBody({
    type: RegisterDto,
    description: 'User registration data',
    examples: {
      'valid-registration': {
        summary: 'Valid registration example',
        value: {
          email: 'john.doe@example.com',
          password: 'securePassword123',
          firstName: 'John',
          lastName: 'Doe',
          phone: '+1234567890',
        },
      },
    },
  })
  @Post('register')
  async register(
    @Body(ValidationPipe) registerDto: RegisterDto,
  ): Promise<AuthResponse> {
    return this.authService.register(registerDto);
  }

  @Public()
  @ApiOperation({
    summary: 'User login',
    description:
      'Authenticates a user with email and password. Returns a JWT token upon successful authentication.',
  })
  @ApiResponse({
    status: 200,
    description: 'Login successful',
    schema: {
      type: 'object',
      properties: {
        access_token: {
          type: 'string',
          description: 'JWT access token for authentication',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        },
        user: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Unique user identifier',
              example: '507f1f77bcf86cd799439011',
            },
            email: {
              type: 'string',
              description: 'User email address',
              example: 'user@example.com',
            },
            firstName: {
              type: 'string',
              description: 'User first name',
              example: 'John',
            },
            lastName: {
              type: 'string',
              description: 'User last name',
              example: 'Doe',
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid credentials',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Invalid email or password' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation errors',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'array',
          items: { type: 'string' },
          example: [
            'email must be an email',
            'password must be at least 6 characters',
          ],
        },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @ApiBody({
    type: LoginDto,
    description: 'User login credentials',
    examples: {
      'valid-login': {
        summary: 'Valid login example',
        value: {
          email: 'john.doe@example.com',
          password: 'securePassword123',
        },
      },
    },
  })
  @Post('login')
  async login(@Body(ValidationPipe) loginDto: LoginDto): Promise<AuthResponse> {
    return this.authService.login(loginDto);
  }

  @Public()
  @ApiOperation({
    summary: 'Send login OTP',
    description:
      'Sends a one-time password (OTP) to the specified email if the account exists.',
  })
  @ApiResponse({ status: 200, description: 'OTP sent (if account exists).' })
  @ApiBody({ type: SendLoginOtpDto })
  @Post('login/otp/send')
  async sendLoginOtp(
    @Body(ValidationPipe) sendLoginOtpDto: SendLoginOtpDto,
  ): Promise<{ message: string }> {
    await this.authService.sendLoginOtp(sendLoginOtpDto.email);
    return {
      message: 'If an account exists for this email, an OTP has been sent.',
    };
  }

  @Public()
  @ApiOperation({
    summary: 'Verify login OTP',
    description: 'Verifies the provided OTP and returns a JWT on success.',
  })
  @ApiResponse({ status: 200, description: 'OTP verified successfully.' })
  @ApiResponse({ status: 401, description: 'Invalid or expired OTP.' })
  @ApiBody({ type: VerifyLoginOtpDto })
  @Post('login/otp/verify')
  async verifyLoginOtp(
    @Body(ValidationPipe) verifyLoginOtpDto: VerifyLoginOtpDto,
  ): Promise<AuthResponse> {
    return this.authService.verifyLoginOtp(
      verifyLoginOtpDto.email,
      verifyLoginOtpDto.otp,
    );
  }

  @Public()
  @ApiOperation({
    summary: 'Request password reset OTP',
    description:
      'Sends a password reset OTP to the specified email if the account exists.',
  })
  @ApiResponse({
    status: 200,
    description: 'Password reset OTP sent (if account exists).',
  })
  @ApiBody({ type: SendPasswordResetDto })
  @Post('password/reset/request')
  async sendPasswordReset(
    @Body(ValidationPipe) sendPasswordResetDto: SendPasswordResetDto,
  ): Promise<{ message: string }> {
    await this.authService.sendPasswordResetToken(sendPasswordResetDto.email);
    return {
      message:
        'If an account exists for this email, a password reset OTP has been sent.',
    };
  }

  @Public()
  @ApiOperation({
    summary: 'Reset password with OTP',
    description:
      'Resets the password for the account associated with the provided OTP.',
  })
  @ApiResponse({ status: 200, description: 'Password reset successful.' })
  @ApiResponse({ status: 401, description: 'Invalid or expired reset OTP.' })
  @ApiBody({ type: ResetPasswordDto })
  @Post('password/reset/confirm')
  async resetPassword(
    @Body(ValidationPipe) resetPasswordDto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    await this.authService.resetPassword(
      resetPasswordDto.token,
      resetPasswordDto.password,
      resetPasswordDto.email,
    );
    return { message: 'Password reset successful.' };
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get user profile',
    description:
      "Retrieves the authenticated user's profile information. Requires a valid JWT token in the Authorization header.",
  })
  @ApiResponse({
    status: 200,
    description: 'Profile retrieved successfully',
    schema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Unique user identifier',
          example: '507f1f77bcf86cd799439011',
        },
        email: {
          type: 'string',
          description: 'User email address',
          example: 'user@example.com',
        },
        firstName: {
          type: 'string',
          description: 'User first name',
          example: 'John',
        },
        lastName: {
          type: 'string',
          description: 'User last name',
          example: 'Doe',
        },
        phone: {
          type: 'string',
          description: 'User phone number',
          example: '+1234567890',
          nullable: true,
        },
        isActive: {
          type: 'boolean',
          description: 'User account status',
          example: true,
        },
        lastLogin: {
          type: 'string',
          format: 'date-time',
          description: 'Last login timestamp',
          example: '2023-12-01T10:30:00.000Z',
          nullable: true,
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Unauthorized' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @Get('profile')
  getProfile(@CurrentUser() user: userSchema.UserDocument) {
    return {
      id: (user as UserI)._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      isActive: user.isActive,
      lastLogin: user.lastLogin,
    };
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Refresh access token',
    description:
      'Generates a new JWT access token using the current user context. Requires a valid JWT token in the Authorization header.',
  })
  @ApiResponse({
    status: 201,
    description: 'Token refreshed successfully',
    schema: {
      type: 'object',
      properties: {
        access_token: {
          type: 'string',
          description: 'New JWT access token for authentication',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - invalid or missing JWT token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Unauthorized' },
        error: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @Post('refresh')
  refresh(@CurrentUser() user: userSchema.UserDocument): {
    access_token: string;
  } {
    const payload = { sub: (user as UserI)._id.toString(), email: user.email };

    return { access_token: this.authService.generateToken(payload) };
  }
}
