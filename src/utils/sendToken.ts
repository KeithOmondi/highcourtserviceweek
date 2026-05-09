import jwt from 'jsonwebtoken';
import { Response } from 'express';
import { config } from '../config/env';
import { UserRole } from '../config/roles';

interface UserPayload {
  id: string;
  role: UserRole;
  email: string;
  station?: string | null;
  name?: string;
  is_verified?: boolean;
}

export const sendToken = (user: UserPayload, statusCode: number, res: Response): void => {
  const accessToken = jwt.sign(
    { 
      id: user.id, 
      role: user.role, 
      email: user.email,
      station: user.station || null
    },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiration as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    { id: user.id },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiration as jwt.SignOptions['expiresIn'] }
  );

  const cookieOptions: {
    expires: Date;
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'lax' | 'strict' | 'none';
    path: string;
    domain?: string;
  } = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: config.env === 'production' ? 'strict' : 'lax',
    path: '/',
  };

  // Only add domain in production if specified
  if (config.env === 'production' && config.cookieDomain) {
    cookieOptions.domain = config.cookieDomain;
  }

  // For localhost, never set domain
  if (config.env === 'development') {
    delete cookieOptions.domain;
  }

  res.status(statusCode)
    .cookie('refreshToken', refreshToken, cookieOptions)
    .json({
      success: true,
      accessToken,
      user: {
        id: user.id,
        role: user.role,
        email: user.email,
        station: user.station || null,
        name: user.name,
        is_verified: user.is_verified ?? true
      }
    });
};