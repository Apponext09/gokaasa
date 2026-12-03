import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteAccountSchema,
  registerSchema,
  signupOtpRequestSchema,
  signupOtpVerifySchema,
} from '../../src/validators/auth.validator.js';

test('signupOtpRequestSchema and signupOtpVerifySchema validate email and 6-digit code', () => {
  assert.equal(signupOtpRequestSchema.safeParse({ email: ' User@Example.com ' }).success, true);
  assert.equal(signupOtpRequestSchema.safeParse({ email: 'not-an-email' }).success, false);

  assert.equal(signupOtpVerifySchema.safeParse({ email: 'user@example.com', code: '123456' }).success, true);
  assert.equal(signupOtpVerifySchema.safeParse({ email: 'user@example.com', code: '12345' }).success, false);
  assert.equal(signupOtpVerifySchema.safeParse({ email: 'user@example.com', code: 'abcdef' }).success, false);
});

test('registerSchema requires emailVerificationToken', () => {
  const missingToken = registerSchema.safeParse({
    email: 'user@example.com',
    password: 'Password123!',
    firstName: 'Asha',
    lastName: 'Rao',
  });
  assert.equal(missingToken.success, false);

  const valid = registerSchema.safeParse({
    email: 'user@example.com',
    password: 'Password123!',
    firstName: 'Asha',
    lastName: 'Rao',
    emailVerificationToken: 'tok_verified_1234567890',
  });
  assert.equal(valid.success, true);
});

test('deleteAccountSchema requires exact DELETE confirmation', () => {
  assert.equal(deleteAccountSchema.safeParse({ confirmation: 'DELETE' }).success, true);
  assert.equal(deleteAccountSchema.safeParse({ confirmation: 'DELETE', password: 'Password123!' }).success, true);
  assert.equal(deleteAccountSchema.safeParse({ confirmation: 'delete' }).success, false);
});
