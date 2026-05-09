import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ApiError } from '../utils/ApiError';
import { catchAsync } from '../utils/catchAsync';
import { UserRole } from '../config/roles';
import { config } from '../config/env';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role: UserRole;
    email: string;
    station: string | null; // ← add
  };
}

interface DecodedToken {
  id: string;
  role: UserRole;
  email: string;
  station: string | null; // ← add
  iat: number;
  exp: number;
}

export const auth = (...allowedRoles: UserRole[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new ApiError(401, 'Please authenticate'));
    }

    const token = authHeader.split(' ')[1];

    try {
      const decoded = jwt.verify(token, config.jwt.accessSecret) as DecodedToken;

      (req as AuthenticatedRequest).user = {
        id:      decoded.id,
        role:    decoded.role,
        email:   decoded.email,
        station: decoded.station ?? null, // ← pass through from token
      };

      const user = (req as AuthenticatedRequest).user;

      if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
        return next(new ApiError(403, 'Forbidden: You do not have permission'));
      }

      next();
    } catch (error) {
      throw new ApiError(401, 'Invalid or expired token');
    }
  });
};

export const restrictTo = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user || !roles.includes(authReq.user.role)) {
      throw new ApiError(403, 'You do not have permission to perform this action');
    }
    next();
  };
};