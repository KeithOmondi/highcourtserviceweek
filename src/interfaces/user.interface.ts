import { UserRole } from "../config/roles";

export interface IUser {
  id: number;
  name: string;
  email: string;
  password?: string | null;        // null = account created but password not yet set (court_assistant flow)
  role: UserRole;
  station?: string | null;         // null = no restriction (dr/admin); set for court_assistant
  is_verified: boolean;
  verification_token?: string | null;
  reset_password_token?: string | null;
  reset_password_expire?: Date | null;
  created_at?: Date;
}