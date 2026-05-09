import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { catchAsync } from '../utils/catchAsync';
import { userService } from '../services/user.service';
import { sendToken } from '../utils/sendToken';
import { ApiError } from '../utils/ApiError';
import { UserRole } from '../config/roles';
import { sendResetPasswordMail, sendVerificationMail, sendCourtAssistantWelcomeMail } from '../utils/sendMail';
import { config } from '../config/env';
import jwt from 'jsonwebtoken';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role: UserRole;
    email: string;
    station: string | null;
  };
}

// ─── 1. Register (DR self-registration with station) ─────────────────────────

export const register = catchAsync(async (req: Request, res: Response) => {
  const { name, email, password, role = 'dr', station } = req.body;

  // Self-registration is restricted to 'dr' only.
  // court_assistant accounts must be created by a DR via createCourtAssistant.
  if (!['dr'].includes(role)) {
    throw new ApiError(403, 'Self-registration is only available for DR accounts');
  }

  // Validate station for DR registration
  if (!station) {
    throw new ApiError(400, 'Station/Court assignment is required for DR registration');
  }

  const existingUser = await userService.getUserByEmail(email);
  if (existingUser) throw new ApiError(400, 'Email already registered');

  const hashedPassword = await bcrypt.hash(password, 10);
  const verificationToken = crypto.randomBytes(32).toString('hex');

  const newUser = await userService.createUser({
    name,
    email,
    password: hashedPassword,
    role,
    station,  // ← Station assigned during registration
    verification_token: verificationToken,
  });

  await sendVerificationMail(newUser.email, verificationToken, newUser.name);

  res.status(201).json({
    success: true,
    message: `Account created successfully! A verification email has been sent to ${newUser.email}. Please verify your account to log in.`,
    data: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      station: newUser.station,
    },
  });
});

// ─── 2. Create Court Assistant (DR/Admin only) ────────────────────────────────

/**
 * POST /api/auth/court-assistant
 *
 * A DR or Admin creates a court_assistant account.
 * The clerk receives a welcome email with a one-time setup link to set their
 * own password — they never see a temporary password in plain text.
 *
 * The clerk's station is ALWAYS inherited from the creating DR.
 * This ensures data isolation between different stations/courts.
 *
 * Accessible by: dr, admin, super_admin
 */
export const createCourtAssistant = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const { name, email } = req.body;

  // Guard: only dr and above can create court_assistant accounts
  const allowedRoles: UserRole[] = ['dr', 'admin', 'super_admin'];
  if (!allowedRoles.includes(authReq.user.role)) {
    throw new ApiError(403, 'Only a DR or Admin can create court assistant accounts');
  }

  if (!name || !email) {
    throw new ApiError(400, 'name and email are required');
  }

  const existingUser = await userService.getUserByEmail(email);
  if (existingUser) throw new ApiError(400, 'Email already registered');

  // Get the creating DR's station
  const creatingDR = await userService.getUserById(Number(authReq.user.id));
  
  if (!creatingDR || !creatingDR.station) {
    throw new ApiError(403, 'Your account does not have a station assigned. Court assistants can only be created for your assigned station.');
  }
  
  // Force the clerk to inherit the DR's station
  const resolvedStation = creatingDR.station;

  // Generate a one-time password-setup token (same mechanism as reset password)
  const setupToken = crypto.randomBytes(32).toString('hex');
  const hashedSetupToken = crypto.createHash('sha256').update(setupToken).digest('hex');

  const newAssistant = await userService.createUser({
    name,
    email,
    password: null,                          // No password until they set one
    role: 'court_assistant',
    station: resolvedStation,                // Inherited from DR
    is_verified: true,                       // Email already known — skip verification step
    reset_password_token: hashedSetupToken,  // Reuse reset flow for initial setup
    reset_password_expire: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hrs
  });

  // Send the clerk a welcome email with their setup link
  await sendCourtAssistantWelcomeMail(
    newAssistant.email,
    setupToken,
    newAssistant.name,
    authReq.user.email,                       // So the clerk knows who created their account
    resolvedStation,                          // Their assigned station
  );

  res.status(201).json({
    success: true,
    message: `Court assistant account created for ${name} at ${resolvedStation}. A setup email has been sent to ${email}.`,
    data: {
      id:      newAssistant.id,
      name:    newAssistant.name,
      email:   newAssistant.email,
      role:    newAssistant.role,
      station: resolvedStation,
    },
  });
});

// ─── 3. Login ─────────────────────────────────────────────────────────────────

export const login = catchAsync(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const user = await userService.getUserByEmail(email);

  if (!user || !user.password) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password);
  if (!isPasswordMatch) throw new ApiError(401, 'Invalid email or password');

  if (!user.is_verified) {
    throw new ApiError(403, 'Your email is not verified. Please check your inbox.');
  }

  // Pass the FULL user object including station and name
  sendToken(
    { 
      id: String(user.id), 
      role: user.role, 
      email: user.email,
      station: user.station,
      name: user.name,
      is_verified: user.is_verified
    }, 
    200, 
    res
  );
});

// ─── 4. Forgot Password ───────────────────────────────────────────────────────

export const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  const { email } = req.body;
  const user = await userService.getUserByEmail(email);

  if (user) {
    const resetToken = crypto.randomBytes(20).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

    await userService.updateUser(user.id, {
      reset_password_token: hashedToken,
      reset_password_expire: new Date(Date.now() + 10 * 60 * 1000),
    });

    await sendResetPasswordMail(user.email, resetToken, user.name);
  }

  res.status(200).json({
    success: true,
    message: 'If an account with that email exists, a reset link has been sent.',
  });
});

// ─── 5. Reset Password (also used for first-time setup by court assistants) ───

export const resetPassword = catchAsync(async (req: Request, res: Response) => {
  const { token } = req.params;
  const { password } = req.body;

  if (!password) throw new ApiError(400, 'Please provide a new password');

  const hashedToken = crypto.createHash('sha256').update(token as string).digest('hex');
  const user = await userService.getUserByToken('reset_password_token', hashedToken);

  if (!user || !user.reset_password_expire) {
    throw new ApiError(400, 'Password reset token is invalid');
  }

  if (new Date(user.reset_password_expire) < new Date()) {
    throw new ApiError(400, 'Password reset token has expired');
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await userService.updateUser(user.id, {
    password: hashedPassword,
    reset_password_token: null as any,
    reset_password_expire: null as any,
  });

  res.status(200).json({
    success: true,
    message: 'Password has been set successfully. You may now log in.',
  });
});

// ─── 6. Update Password (logged-in users) ────────────────────────────────────

export const updatePassword = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;

  const user = await userService.getUserByEmail(authReq.user.email);
  if (!user || !user.password) throw new ApiError(404, 'User not found');

  const isMatch = await bcrypt.compare(req.body.currentPassword, user.password);
  if (!isMatch) throw new ApiError(401, 'Current password is wrong');

  const hashedPassword = await bcrypt.hash(req.body.newPassword, 10);
  await userService.updateUser(Number(authReq.user.id), { password: hashedPassword });

  res.status(200).json({ success: true, message: 'Password changed successfully' });
});

// ─── 7. Verify Email ──────────────────────────────────────────────────────────

export const verifyEmail = catchAsync(async (req: Request, res: Response) => {
  const token = req.params.token as string;
  const user = await userService.getUserByToken('verification_token', token);

  if (!user) throw new ApiError(400, 'Invalid verification token');

  await userService.updateUser(user.id, {
    is_verified: true,
    verification_token: null as any,
  });

  res.status(200).json({ success: true, message: 'Email verified successfully' });
});

// ─── 8. Logout ────────────────────────────────────────────────────────────────

// In your auth.controller.ts - update logout
export const logout = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  
  // Clear the refresh token cookie
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: 'lax',
    path: '/',
  });

  // Optional: Also blacklist the token in database if you have that feature
  // await userService.removeRefreshToken(refreshToken);

  res.status(200).json({ 
    success: true, 
    message: 'Logged out successfully' 
  });
});

// ─── 9. Refresh Tokens ────────────────────────────────────────────────────────

// In your auth.controller.ts - update refreshTokens
export const refreshTokens = catchAsync(async (req: Request, res: Response) => {
  // Get refreshToken from cookie instead of body
  const refreshToken = req.cookies.refreshToken;
  
  if (!refreshToken) {
    throw new ApiError(401, 'Refresh token not found');
  }

  try {
    const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret) as { id: string };
    
    const user = await userService.getUserById(decoded.id);
    if (!user) {
      throw new ApiError(401, 'Invalid refresh token');
    }

    const newAccessToken = jwt.sign(
      { 
        id: user.id, 
        role: user.role, 
        email: user.email,
        station: user.station 
      },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiration as jwt.SignOptions['expiresIn'] }
    );

    res.status(200).json({
      success: true,
      accessToken: newAccessToken
    });
  } catch (error) {
    // Clear the invalid cookie
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: config.env === 'production',
      sameSite: 'lax',
      path: '/',
    });
    throw new ApiError(401, 'Invalid or expired refresh token');
  }
});

// ─── 10. Update DR Station (Admin only or DR self-update) ─────────────────────

export const updateDrStation = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const { station } = req.body;
  const userId = req.params.id || authReq.user.id;

  // Only admins can update other DRs, or DRs can update themselves
  if (authReq.user.role !== 'admin' && Number(userId) !== Number(authReq.user.id)) {
    throw new ApiError(403, 'You can only update your own station');
  }

  if (!station) {
    throw new ApiError(400, 'Station is required');
  }

  const user = await userService.getUserById(Number(userId));
  if (!user || user.role !== 'dr') {
    throw new ApiError(404, 'DR account not found');
  }

  const updated = await userService.updateUser(Number(userId), { station });

  res.status(200).json({
    success: true,
    message: 'Station updated successfully',
    data: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      station: updated.station,
    }
  });
});

// ─── 11. Get Current User (with full details) ─────────────────────────────────

export const getCurrentUser = catchAsync(async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  
  const user = await userService.getUserById(Number(authReq.user.id));
  
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  
  res.status(200).json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      station: user.station,
      is_verified: user.is_verified,
    }
  });
});