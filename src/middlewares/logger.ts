import { Request, Response, NextFunction } from 'express';
import { config } from '../config/env';

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  if (config.env === 'development') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
};