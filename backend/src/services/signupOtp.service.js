import { randomInt } from 'node:crypto';
import { config } from '../config/index.js';
import { withTransaction } from '../db/pool.js';
import { signupOtpRepository } from '../repositories/signupOtp.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { renderEmail } from '../email/templates.js';
import { generateToken, hashToken } from '../utils/crypto.js';
import { AppError } from '../utils/AppError.js';
import { mailService } from './mail.service.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('signup-otp');
const MINUTE_MS = 60 * 1000;

function generateCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export const signupOtpService = {
  async requestOtp(email) {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    const code = generateCode();
    const expiresAt = new Date(Date.now() + config.partner.otpTtlMinutes * MINUTE_MS);
    await signupOtpRepository.upsertPending(email, {
      codeHash: hashToken(code),
      expiresAt,
    });

    const message = renderEmail('customerSignupOtp', {
      code,
      ttlMinutes: config.partner.otpTtlMinutes,
      supportEmail: config.mail.supportEmail,
    });

    try {
      await mailService.send({ to: email, ...message });
    } catch (error) {
      log.error('could not send signup otp email', { message: error.message });
      throw AppError.serviceUnavailable('We could not send the verification email. Please try again in a moment.');
    }

    return {
      sent: true,
      expiresAt,
      message: `Verification code sent to ${email}.`,
    };
  },

  async verifyOtp(email, code) {
    return withTransaction(async (client) => {
      const pending = await signupOtpRepository.findByEmail(email, { client, forUpdate: true });
      if (!pending) {
        throw AppError.badRequest('Request a verification code first');
      }
      if (pending.expires_at <= new Date()) {
        throw AppError.badRequest('That verification code has expired. Request a new code.');
      }
      if (pending.attempts >= config.partner.otpMaxAttempts) {
        throw AppError.badRequest('Too many incorrect attempts. Request a new code.');
      }

      if (hashToken(code) !== pending.code_hash) {
        await signupOtpRepository.incrementAttempts(pending.id, client);
        throw AppError.badRequest('The verification code is incorrect');
      }

      const verificationToken = generateToken(32);
      const expiresAt = new Date(Date.now() + 15 * MINUTE_MS);
      await signupOtpRepository.markVerified(
        pending.id,
        {
          verificationTokenHash: hashToken(verificationToken),
          expiresAt,
        },
        client,
      );

      return {
        verified: true,
        emailVerificationToken: verificationToken,
      };
    });
  },
};
