import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser'; // ← ADD THIS
import { config } from './config/env';
import { requestLogger } from './middlewares/logger';
import { errorConverter, errorHandler } from './middlewares/error';
import { ApiError } from './utils/ApiError';
import authRoutes from "./routes/auth.routes";
import matterRouter from './routes/matter.routes';
import courtRoutes from './routes/court.routes';

const app: Application = express();

// 1. Security & Parsing Middleware
app.use(helmet());

// Cookie parser - must be before routes
app.use(cookieParser()); // ← ADD THIS HERE

// ---------------- CORS Configuration ----------------
app.use(
  cors({
    origin: config.FRONTEND_URL,
    credentials: true, // This is correct
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "Cookie", // ← Add Cookie to allowed headers
    ],
    exposedHeaders: ["Set-Cookie"], // ← Add this to expose cookies
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// 2. Routes
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
});

app.use("/api/v1/auth", authRoutes);
app.use('/api/v1/matters', matterRouter);
app.use('/api/v1/courts', courtRoutes);

// 3. 404 Catch-all
app.use((req, res, next) => {
  next(new ApiError(404, 'Route not found'));
});

// 4. Error Handling (Must be last)
app.use(errorConverter);
app.use(errorHandler);

export default app;