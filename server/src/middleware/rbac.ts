import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, UserRole } from '../types/index.js';

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Forbidden: This resource requires one of the following roles: ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
};

export const requireAdmin = requireRole(['ADMIN']);
export const requireCompanyAdminOrAdmin = requireRole(['ADMIN', 'COMPANY_ADMIN']);

export const requireScope = (requiredScope: string) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    // Only restrict when authenticated via an X-API-Key; JWT user sessions obey role permissions
    if (req.user?.apiKeyScopes) {
      const scopes = req.user.apiKeyScopes;
      if (!scopes.includes('*') && !scopes.includes(requiredScope)) {
        res.status(403).json({
          success: false,
          message: `API key missing required scope: ${requiredScope}`,
        });
        return;
      }
    }
    next();
  };
};
