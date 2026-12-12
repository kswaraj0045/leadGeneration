import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { CryptoService } from '../services/cryptoService.js';
import { AuthenticatedRequest, AuthUserPayload } from '../types/index.js';
import { parseJsonArray } from '../lib/json.js';

async function resolveApiKeyUser(rawKey: string): Promise<AuthUserPayload | null> {
  const keyHash = CryptoService.hashApiKey(rawKey.trim());
  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash },
    select: {
      id: true,
      organizationId: true,
      createdByUserId: true,
      scopes: true,
      revokedAt: true,
    },
  });

  if (!apiKey || apiKey.revokedAt) return null;

  await prisma.apiKey.update({
    where: { id: apiKey.id },
    data: { lastUsedAt: new Date() },
  }).catch(() => {});

  return {
    userId: apiKey.createdByUserId,
    email: `apikey+${apiKey.id}@viaset.local`,
    role: 'COMPANY_USER',
    organizationId: apiKey.organizationId,
    apiKeyScopes: parseJsonArray(apiKey.scopes),
  };
}

export const authenticateToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  const apiKeyHeader = req.headers['x-api-key'];
  if (typeof apiKeyHeader === 'string' && apiKeyHeader.trim().length > 0) {
    try {
      const apiKeyUser = await resolveApiKeyUser(apiKeyHeader);
      if (apiKeyUser) {
        req.user = apiKeyUser;
        next();
        return;
      }
      res.status(401).json({ success: false, message: 'Invalid or revoked API key.' });
      return;
    } catch {
      res.status(401).json({ success: false, message: 'API key authentication failed.' });
      return;
    }
  }

  // Extract from HTTP-only cookie first, fallback to Authorization header
  let token = req.cookies?.viaset_token;

  if (!token && req.headers.authorization) {
    const authHeader = req.headers.authorization;
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
  }

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in to access this resource.',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthUserPayload;
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired session. Please log in again.',
    });
  }
};

export const optionalAuthenticateToken = async (req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> => {
  const apiKeyHeader = req.headers['x-api-key'];
  if (typeof apiKeyHeader === 'string' && apiKeyHeader.trim().length > 0) {
    try {
      const apiKeyUser = await resolveApiKeyUser(apiKeyHeader);
      if (apiKeyUser) {
        req.user = apiKeyUser;
      }
    } catch {
      // Ignore optional API key error
    }
    next();
    return;
  }

  let token = req.cookies?.viaset_token;

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as AuthUserPayload;
      req.user = decoded;
    } catch {
      // Ignore token verification error for optional auth
    }
  }
  next();
};
