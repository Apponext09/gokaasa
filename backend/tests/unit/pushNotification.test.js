import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPushMessages, extractInvalidTokens } from '../../src/services/pushPayload.js';
import { registerPushTokenSchema, unregisterPushTokenSchema } from '../../src/validators/notification.validator.js';

test('buildPushMessages formats Expo push payloads for each token', () => {
  const messages = buildPushMessages(['ExponentPushToken[abc]', 'ExpoPushToken[def]'], {
    title: 'Booking confirmed',
    body: 'Your stay is confirmed.',
    data: { type: 'booking.confirmed', entityType: 'booking', entityId: 42 },
  });

  assert.equal(messages.length, 2);
  assert.deepEqual(messages[0], {
    to: 'ExponentPushToken[abc]',
    sound: 'default',
    title: 'Booking confirmed',
    body: 'Your stay is confirmed.',
    data: { type: 'booking.confirmed', entityType: 'booking', entityId: 42 },
  });
});

test('extractInvalidTokens returns only DeviceNotRegistered tokens', () => {
  const messages = [
    { to: 'ExponentPushToken[good]' },
    { to: 'ExponentPushToken[stale]' },
    { to: 'ExponentPushToken[transient]' },
  ];
  const tickets = [
    { status: 'ok', id: '1' },
    { status: 'error', details: { error: 'DeviceNotRegistered' } },
    { status: 'error', details: { error: 'MessageRateExceeded' } },
  ];

  assert.deepEqual(extractInvalidTokens(messages, tickets), ['ExponentPushToken[stale]']);
});

test('push token validators accept valid Expo tokens and reject invalid ones', () => {
  const valid = registerPushTokenSchema.safeParse({ token: 'ExponentPushToken[abc123XYZ]', platform: 'android' });
  assert.equal(valid.success, true);

  const invalid = registerPushTokenSchema.safeParse({ token: 'not-an-expo-token', platform: 'android' });
  assert.equal(invalid.success, false);

  const unreg = unregisterPushTokenSchema.safeParse({ token: 'ExpoPushToken[xyz789]' });
  assert.equal(unreg.success, true);
});
