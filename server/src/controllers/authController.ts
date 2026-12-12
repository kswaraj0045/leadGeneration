import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/authService.js';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  updatePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';

const COOKIE_NAME = 'viaset_token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = registerSchema.parse(req.body);
      const { user, token } = await AuthService.register(validated);

      res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
      res.status(201).json({
        success: true,
        message: 'Account registered successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
            organizationId: user.organizationId,
            organization: (user as any).organization,
          },
          token,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const validated = loginSchema.parse(req.body);
      const { user, token } = await AuthService.login(validated.email, validated.password);

      res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
      res.json({
        success: true,
        message: 'Logged in successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
            organizationId: user.organizationId,
            organization: user.organization,
          },
          token,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async logout(_req: Request, res: Response): Promise<void> {
    res.clearCookie(COOKIE_NAME);
    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  }

  static async me(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthenticated' });
        return;
      }
      const user = await AuthService.getProfile(req.user.userId);
      res.json({
        success: true,
        data: { user },
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateProfile(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthenticated' });
        return;
      }
      const validated = updateProfileSchema.parse(req.body);
      const user = await AuthService.updateProfile(req.user.userId, validated);
      res.json({
        success: true,
        message: 'Profile updated successfully',
        data: { user },
      });
    } catch (err) {
      next(err);
    }
  }

  static async updatePassword(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthenticated' });
        return;
      }
      const validated = updatePasswordSchema.parse(req.body);
      await AuthService.updatePassword(req.user.userId, validated.currentPassword, validated.newPassword);
      res.json({
        success: true,
        message: 'Password updated successfully',
      });
    } catch (err: any) {
      if (err?.message === 'Current password is incorrect.') {
        res.status(400).json({ success: false, message: err.message });
        return;
      }
      next(err);
    }
  }

  static async sendVerification(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthenticated' });
        return;
      }
      const profile = await AuthService.getProfile(req.user.userId);
      if (profile.emailVerified) {
        res.json({ success: true, message: 'Email address is already verified.' });
        return;
      }
      const sent = await AuthService.createAndSendEmailVerification(profile.id, profile.email, profile.fullName);
      res.json({
        success: true,
        message: 'Verification email dispatched.',
        data: sent,
      });
    } catch (err) {
      next(err);
    }
  }

  static async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = verifyEmailSchema.parse(req.body);
      const data = await AuthService.verifyEmailToken(token);
      res.json({
        success: true,
        message: 'Email address verified successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      const result = await AuthService.requestPasswordReset(email);
      res.json({
        success: true,
        message: 'If an account matches that email address, a password reset link has been sent.',
        data: result.devResetToken ? { devResetToken: result.devResetToken } : undefined,
      });
    } catch (err) {
      next(err);
    }
  }

  static async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, newPassword } = resetPasswordSchema.parse(req.body);
      await AuthService.resetPassword(token, newPassword);
      res.json({
        success: true,
        message: 'Password reset successfully. You can now sign in with your new password.',
      });
    } catch (err) {
      next(err);
    }
  }
}
