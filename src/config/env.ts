import dotenv from 'dotenv';
import joi from 'joi';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

// 1. Define the Interface
interface Config {
  env: string;
  port: number;
  FRONTEND_URL: string;
  cookieDomain?: string; // ← Add optional cookie domain
  jwt: {
    accessSecret: string;
    accessExpiration: string;
    refreshSecret: string;
    refreshExpiration: string;
  };
  databaseUrl: string;
  email: {
    apiKey: string;
    fromEmail: string;
    fromName: string;
  };
}

// 2. Define the Schema
const envVarsSchema = joi.object({
  NODE_ENV: joi.string().valid('development', 'production', 'test').required(),
  PORT: joi.number().default(3000),
  FRONTEND_URL: joi.string().uri().required().description('Frontend application URL'),
  COOKIE_DOMAIN: joi.string().optional().description('Domain for cookies (production only)'), // ← Add this
  JWT_ACCESS_SECRET: joi.string().required().description('JWT access secret key'),
  JWT_ACCESS_EXPIRATION: joi.string().default('15m'),
  JWT_REFRESH_SECRET: joi.string().required().description('JWT refresh secret key'),
  JWT_REFRESH_EXPIRATION: joi.string().default('7d'),
  DATABASE_URL: joi.string().required().description('PostgreSQL connection string'),
  BREVO_API_KEY: joi.string().required().description('Brevo API Key'),
  MAIL_FROM_EMAIL: joi.string().email().required().description('Sender email'),
  MAIL_FROM_NAME: joi.string().required().description('Sender name'),
}).unknown();

const { value: envVars, error } = envVarsSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// 3. Map to the structured Config object
export const config: Config = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  FRONTEND_URL: envVars.FRONTEND_URL,
  cookieDomain: envVars.COOKIE_DOMAIN, // ← Optional
  jwt: {
    accessSecret: envVars.JWT_ACCESS_SECRET,
    accessExpiration: envVars.JWT_ACCESS_EXPIRATION,
    refreshSecret: envVars.JWT_REFRESH_SECRET,
    refreshExpiration: envVars.JWT_REFRESH_EXPIRATION,
  },
  databaseUrl: envVars.DATABASE_URL,
  email: {
    apiKey: envVars.BREVO_API_KEY,
    fromEmail: envVars.MAIL_FROM_EMAIL,
    fromName: envVars.MAIL_FROM_NAME,
  },
};