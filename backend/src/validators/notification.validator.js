import { z } from 'zod';

export const notificationListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const notificationIdParam = z.object({
  id: z.coerce.number().int().positive(),
});

const EXPO_PUSH_TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export const registerPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(255).regex(EXPO_PUSH_TOKEN_RE, 'Invalid Expo push token'),
  platform: z.enum(['ios', 'android', 'web']).default('android'),
});

export const unregisterPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(255).regex(EXPO_PUSH_TOKEN_RE, 'Invalid Expo push token'),
});
