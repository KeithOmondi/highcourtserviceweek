import { UserRole } from '../config/roles';

declare global {
  namespace Express {
    interface Request {
      user: {
        id: string;
        role: UserRole;
        email: string;
        station: string | null; // null if not yet assigned
      };
    }
  }
}

export {};