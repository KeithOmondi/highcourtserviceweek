export const roles = {
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
  DR: 'dr',
  COURT_ASSISTANT: 'court_assistant',
} as const;

export type UserRole = typeof roles[keyof typeof roles];