import app from './app';
import { config } from './config/env';
import { connectDB } from './config/db'; // Import our new DB logic
import { Server } from 'http';

let server: Server;

const startServer = async () => {
  try {
    // 1. Connect to PostgreSQL first
    await connectDB();

    // 2. Start the Express server
    server = app.listen(config.port, () => {
      console.log(`
  🚀 System Initialized
  ---------------------------
  Local:       http://localhost:${config.port}
  Environment: ${config.env}
  ---------------------------
  Press CTRL+C to stop
      `);
    });

  } catch (error) {
    console.error('❌ Failed to start system:', error);
    process.exit(1);
  }
};

// Start the initialization
startServer();

// --- Error Handling ---

process.on('unhandledRejection', (err: Error) => {
  console.error(`🛑 Unhandled Rejection: ${err.message}`);
  
  if (server) {
    server.close(() => {
      console.log('Server closed.');
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
});

process.on('uncaughtException', (err: Error) => {
  console.error(`🛑 Uncaught Exception: ${err.message}`);
  process.exit(1);
});