import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authenticate, requirePermission } from '../middleware/authenticate.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimiters.js';
import { uploadSingleImage } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';

import {
  deleteAccountSchema,
  forgotPasswordSchema,
  changePasswordSchema,
  emailChangeRequestSchema,
  emailChangeVerifySchema,
  guestCheckoutSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  signupOtpRequestSchema,
  signupOtpVerifySchema,
  updateProfileSchema,
} from '../validators/auth.validator.js';

export const authRouter = Router();

authRouter.post('/register/send-otp', otpLimiter, validate({ body: signupOtpRequestSchema }), authController.sendSignupOtp);
authRouter.post('/register/verify-otp', authLimiter, validate({ body: signupOtpVerifySchema }), authController.verifySignupOtp);
authRouter.post('/register', authLimiter, validate({ body: registerSchema }), authController.register);
authRouter.post('/guest-checkout', authLimiter, validate({ body: guestCheckoutSchema }), authController.guestCheckout);
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post('/google', authLimiter, validate({ body: googleAuthSchema }), authController.googleLogin);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);

authRouter.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), authController.forgotPassword);
authRouter.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), authController.resetPassword);

authRouter.post('/change-password', authLimiter, authenticate, validate({ body: changePasswordSchema }), authController.changePassword);

authRouter.get('/me', authenticate, authController.me);
authRouter.patch('/me', authenticate, validate({ body: updateProfileSchema }), authController.updateProfile);
authRouter.post('/me/avatar', authenticate, uploadSingleImage, authController.uploadAvatar);
authRouter.delete('/me/avatar', authenticate, authController.removeAvatar);
authRouter.post('/me/delete', authLimiter, authenticate, validate({ body: deleteAccountSchema }), authController.deleteAccount);

authRouter.get('/email-change', authenticate, authController.pendingEmailChange);

authRouter.post('/email-change/request', otpLimiter, authenticate, validate({ body: emailChangeRequestSchema }), authController.requestEmailChange);

authRouter.post('/email-change/resend', otpLimiter, authenticate, authController.resendEmailChange);

authRouter.post('/email-change/verify', otpLimiter, authenticate, validate({ body: emailChangeVerifySchema }), authController.verifyEmailChange);

authRouter.delete('/email-change', authenticate, authController.cancelEmailChange);