import { Pool, QueryResult } from 'pg';
import { config } from './env';

const pool = new Pool({
  connectionString: config.databaseUrl,
  // Add this SSL configuration
  ssl: config.env === 'production' || config.databaseUrl.includes('sslmode=require') 
    ? { rejectUnauthorized: false } 
    : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000, // Increased timeout to 5 seconds
});

export const db = {
  query: (text: string, params?: any[]): Promise<QueryResult> => {
    return pool.query(text, params);
  },
  pool,
};

export const connectDB = async () => {
  try {
    const res = await pool.query('SELECT NOW()');
    console.log(`🐘 PostgreSQL Connected: ${res.rows[0].now}`);
  } catch (err) {
    console.error('❌ Database connection error:', err);
    // Give more descriptive errors for local troubleshooting
    if ((err as any).code === 'ECONNREFUSED') {
       console.error('💡 Hint: Is your PostgreSQL service actually running?');
    }
    process.exit(1);
  }
};