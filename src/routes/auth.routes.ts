import express from 'express';
import * as authController from '../controller/auth.controller';
import { authLimiter } from '../middlewares/rateLimiter';
import { auth } from '../middlewares/auth';

const router = express.Router();

// ─── Public Routes ────────────────────────────────────────────────────────────

router.post('/register',           authLimiter, authController.register);
router.post('/login',              authLimiter, authController.login);
router.get('/verify-email/:token',             authController.verifyEmail);
router.post('/forgot-password',    authLimiter, authController.forgotPassword);
router.patch('/reset-password/:token', authLimiter, authController.resetPassword);

// ─── Protected Routes ─────────────────────────────────────────────────────────

router.post('/refresh-tokens', authController.refreshTokens);
router.post('/logout',         auth(),                                    authController.logout);
router.patch('/update-password', auth(),                                  authController.updatePassword);

// DR/Admin creates a court assistant account — clerk receives a setup email
router.post('/court-assistant', auth('dr', 'admin', 'super_admin'),      authController.createCourtAssistant);

// ─── User Management Routes ───────────────────────────────────────────────────

// Get current user details (includes station)
router.get('/me', auth(), authController.getCurrentUser);

// DR can update their own station, Admin can update any DR
router.patch('/dr/station', auth('dr', 'admin'), authController.updateDrStation);

// Admin only: Update any DR's station by ID
router.patch('/dr/:id/station', auth('admin'), authController.updateDrStation);

// Optional: Get all DRs (admin only)
//router.get('/drs', auth('admin'), authController.getAllDRs);

// Optional: Get all court assistants for a specific station
//router.get('/court-assistants', auth('dr', 'admin'), authController.getCourtAssistants);

export default router;