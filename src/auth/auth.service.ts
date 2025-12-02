import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User, UserDocument } from './schemas/user.schema';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponse } from './interfaces/auth-response.interface';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { MailService } from 'src/mailer/mailer.service';

export interface UserI {
  _id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  isActive: boolean;
  lastLogin?: Date;
  loginOtp?: string;
  loginOtpExpires?: Date;
  resetToken?: string;
  resetTokenExpires?: Date;
}

@Injectable()
export class AuthService {
  private readonly OTP_EXPIRATION_MINUTES = 5;
  private readonly RESET_TOKEN_EXPIRATION_MINUTES = 5;
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    const { email, password, firstName, lastName, phone } = registerDto;

    const existingUser = await this.userModel.findOne({ email });
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const user = new this.userModel({
      email,
      password: hashedPassword,
      firstName,
      lastName,
      phone,
    });

    const savedUser: UserI = (await user.save()) as any;

    if (!savedUser) {
      throw new InternalServerErrorException('User not saved');
    }

    // Clean JWT payload with required 'sub' and optional fields
    const payload: JwtPayload = {
      sub: savedUser._id.toString(),
      email: savedUser.email,
      // role can be added here if user schema includes it
    };
    const access_token = this.jwtService.sign(payload);

    await this.mailService.sendWelcomeEmail({
      name: savedUser.firstName,
      email: savedUser.email,
      loginUrl: process.env.APP_URL || '',
    });

    return {
      access_token,
      user: {
        id: savedUser._id.toString(),
        email: savedUser.email,
        firstName: savedUser.firstName,
        lastName: savedUser.lastName,
      },
    };
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    const { email, password } = loginDto;

    const user: UserI | null = await this.userModel.findOne({ email });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.userModel.findByIdAndUpdate(user._id.toString(), {
      lastLogin: new Date(),
    });
    // Clean JWT payload with required 'sub' and optional fields
    const payload: JwtPayload = {
      sub: user._id.toString(),
      email: user.email,
      // role can be added here if user schema includes it
    };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async validateUserById(userId: string): Promise<UserDocument | null> {
    return this.userModel.findById(userId).select('-password');
  }

  async findUserByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).select('-password');
  }

  async updatePassword(userId: string, newPassword: string): Promise<void> {
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);
    await this.userModel.findByIdAndUpdate(userId, {
      password: hashedPassword,
    });
  }

  generateToken(payload: JwtPayload): string {
    return this.jwtService.sign(payload);
  }

  generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async sendLoginOtp(email: string): Promise<void> {
    const user = await this.userModel.findOne({ email });
    if (!user) {
      return;
    }

    const otp = this.generateOtp();
    const expiration = new Date();
    expiration.setMinutes(
      expiration.getMinutes() + this.OTP_EXPIRATION_MINUTES,
    );

    user.loginOtp = otp;
    user.loginOtpExpires = expiration;
    await user.save();

    // Send OTP via email
    await this.mailService.sendSignInOtp({
      name: user.firstName + ' ' + user.lastName,
      email,
      otp,
      expiryMinutes: this.OTP_EXPIRATION_MINUTES,
    });
  }

  async verifyLoginOtp(email: string, otp: string): Promise<AuthResponse> {
    const user: any = await this.userModel.findOne({
      email,
      loginOtp: otp,
      loginOtpExpires: { $gt: new Date() },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    // Clear OTP after successful verification
    user.loginOtp = undefined;
    user.loginOtpExpires = undefined;
    await user.save();

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Clean JWT payload with required 'sub' and optional fields
    const payload: JwtPayload = {
      sub: user._id.toString(),
      email: user.email,
      // role can be added here if user schema includes it
    };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async sendPasswordResetToken(email: string): Promise<void> {
    const user = await this.userModel.findOne({ email });
    if (!user) {
      // Don't reveal if user exists or not for security
      return;
    }

    const token = this.generateOtp();
    const expiration = new Date();
    expiration.setMinutes(
      expiration.getMinutes() + this.RESET_TOKEN_EXPIRATION_MINUTES,
    );

    user.resetToken = token;
    user.resetTokenExpires = expiration;
    await user.save();

    // Send reset token via email
    await this.mailService.sendForgotPasswordOtp({
      name: user.firstName + ' ' + user.lastName,
      email,
      otp: token,
      expiryMinutes: this.RESET_TOKEN_EXPIRATION_MINUTES,
    });
  }

  async resetPassword(
    token: string,
    newPassword: string,
    email: string,
  ): Promise<void> {
    const user = await this.userModel.findOne({
      resetToken: token,
      resetTokenExpires: { $gt: new Date() },
      email,
    });

    if (!user) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const saltRounds = 12;
    user.password = await bcrypt.hash(newPassword, saltRounds);
    user.resetToken = undefined;
    user.resetTokenExpires = undefined;
    await user.save();
  }
}
