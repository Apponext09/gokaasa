import { z } from 'zod';

// Normalise before validating so "  Asha@Example.com " is accepted and stored as "asha@example.com".
const email = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.email({ message: 'Enter a valid email address' }).max(254),
);

const password = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-zA-Z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');

const name = (label) =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(80, `${label} must be at most 80 characters`)
    .regex(/^[\p{L}\p{M}' .-]+$/u, `${label} contains invalid characters`);

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number')
  .optional()
  .or(z.literal('').transform(() => undefined));

export const signupOtpRequestSchema = z.object({
  email,
});

export const signupOtpVerifySchema = z.object({
  email,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export const registerSchema = z.object({
  email,
  password,
  firstName: name('First name'),
  lastName: name('Last name'),
  phone,
  emailVerificationToken: z.string().trim().min(16, 'Verify your email address first').max(255),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: password,
});

export const emailChangeRequestSchema = z.object({
  newEmail: email,
  currentPassword: z.string().min(1, 'Current password is required').max(128),
});

const optionalProfileText = (max) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).nullable().optional(),
  );

export const updateProfileSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  phone,
  dateOfBirth: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date as YYYY-MM-DD').nullable().optional(),
  ),
  gender: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).nullable().optional(),
  ),
  address: optionalProfileText(255),
  city: optionalProfileText(100),
  state: optionalProfileText(100),
  postalCode: optionalProfileText(20),
  country: optionalProfileText(100),
});

export const emailChangeVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE', { message: 'Type DELETE to confirm account deletion' }),
  password: z.string().max(128).optional(),
});

// Mirrors booking.validator.js's primaryContact.mobile rule exactly -- the same "is this a real mobile
// number" bar applies whether the contact is collected mid-checkout or, as here, at guest-checkout time.
const mobile = z.preprocess(
  (value) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value),
  z.string().regex(/^\+?[0-9]{10,15}$/, 'Enter a valid mobile number'),
);

export const guestCheckoutSchema = z.object({
  email,
  firstName: name('First name'),
  lastName: name('Last name'),
  mobile,
});

export const googleAuthSchema = z
  .object({
    credential: z.string().min(10).optional(),
    accessToken: z.string().min(10).optional(),
  })
  .refine((data) => Boolean(data.credential || data.accessToken), {
    message: 'Either credential or accessToken is required',
  });
