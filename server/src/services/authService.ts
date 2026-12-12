import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { EmailService } from './emailService.js';
import { AuthUserPayload } from '../types/index.js';

export class AuthService {
  static async register(data: {
    email: string;
    password: string;
    fullName: string;
    organizationName: string;
    country?: string;
  }) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });

    if (existing) {
      throw new Error('An account with this email address already exists.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const orgSlug = data.organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') + '-' + Math.random().toString(36).substring(2, 6);

    // Create Organization and User atomically
    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: data.organizationName,
          slug: orgSlug,
          country: data.country || 'India',
          planCode: 'BASIC',
        },
      });

      // Create first monthly usage record
      const now = new Date();
      const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      await tx.monthlyUsage.create({
        data: {
          organizationId: org.id,
          yearMonth,
          searchesUsed: 0,
          exportsUsed: 0,
          savedCompaniesCount: 0,
        },
      });

      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase(),
          fullName: data.fullName,
          passwordHash,
          role: 'COMPANY_ADMIN', // First user in an organization is Company Admin
          organizationId: org.id,
        },
        include: { organization: true },
      });

      return { user, org };
    });

    const token = this.generateToken({
      userId: result.user.id,
      email: result.user.email,
      role: result.user.role as any,
      organizationId: result.org.id,
    });

    await this.createAndSendEmailVerification(result.user.id, result.user.email, result.user.fullName).catch(() => {});

    return { user: result.user, token };
  }

  static async login(email: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { organization: true },
    });

    if (!user) {
      throw new Error('Invalid email or password.');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new Error('Invalid email or password.');
    }

    const token = this.generateToken({
      userId: user.id,
      email: user.email,
      role: user.role as any,
      organizationId: user.organizationId,
    });

    return { user, token };
  }

  static async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        emailVerified: true,
        bookingLink: true,
        createdAt: true,
        organizationId: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            website: true,
            country: true,
            planCode: true,
          },
        },
      },
    });

    if (!user) {
      throw new Error('User account not found.');
    }

    return user;
  }

  static async updateProfile(userId: string, data: { fullName: string; bookingLink?: string }) {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        fullName: data.fullName.trim(),
        ...(data.bookingLink !== undefined ? { bookingLink: data.bookingLink.trim() || null } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        emailVerified: true,
        bookingLink: true,
        createdAt: true,
        organizationId: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            website: true,
            country: true,
            planCode: true,
          },
        },
      },
    });
    return updated;
  }

  static async updatePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new Error('User account not found.');
    }

    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) {
      throw new Error('Current password is incorrect.');
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });
  }

  static generateToken(payload: AuthUserPayload): string {
    return jwt.sign(payload, config.jwtSecret, {
      expiresIn: (config.jwtExpiresIn || '7d') as any,
    });
  }

  static async createAndSendEmailVerification(userId: string, email: string, fullName: string) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await prisma.authToken.create({
      data: {
        userId,
        tokenHash,
        tokenType: 'EMAIL_VERIFY',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    const verifyUrl = `${config.clientUrl}/verify-email?token=${rawToken}`;
    await EmailService.send({
      to: email,
      subject: 'Verify your VIASET email address',
      text: `Hello ${fullName},\n\nConfirm your email address on VIASET: ${verifyUrl}\n\nVerification token: ${rawToken}`,
    });

    return { rawToken: config.nodeEnv !== 'production' ? rawToken : undefined };
  }

  static async verifyEmailToken(rawToken: string) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const record = await prisma.authToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.tokenType !== 'EMAIL_VERIFY' || record.usedAt || record.expiresAt < new Date()) {
      throw Object.assign(new Error('Verification token is invalid or has expired.'), { statusCode: 400 });
    }

    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { emailVerified: true } }),
      prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);

    return { email: record.user.email, emailVerified: true };
  }

  static async requestPasswordReset(email: string) {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) {
      // Do not reveal user existence
      return { sent: true };
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await prisma.authToken.create({
      data: {
        userId: user.id,
        tokenHash,
        tokenType: 'PASSWORD_RESET',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      },
    });

    const resetUrl = `${config.clientUrl}/reset-password?token=${rawToken}`;
    await EmailService.send({
      to: user.email,
      subject: 'VIASET Password Reset Request',
      text: `Hello ${user.fullName},\n\nReset your VIASET password here: ${resetUrl}\n\nThis link expires in 1 hour.`,
    });

    return { sent: true, devResetToken: config.nodeEnv !== 'production' ? rawToken : undefined };
  }

  static async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const record = await prisma.authToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.tokenType !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date()) {
      throw Object.assign(new Error('Password reset token is invalid or has expired.'), { statusCode: 400 });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
  }
}
