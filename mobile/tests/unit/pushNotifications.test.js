import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { notificationsApi } from '../../src/api/notificationsApi.js';
import { registerForPushNotificationsAsync, unregisterPushTokenAsync } from '../../src/utils/pushNotifications.js';

jest.mock('../../src/api/notificationsApi.js', () => ({
  notificationsApi: {
    registerPushToken: jest.fn(() => Promise.resolve()),
    unregisterPushToken: jest.fn(() => Promise.resolve()),
  },
}));

describe('pushNotifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Device.isDevice = true;
  });

  test('requests permission, fetches Expo token, and registers it with backend when granted', async () => {
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ status: 'undetermined' });
    Notifications.requestPermissionsAsync.mockResolvedValueOnce({ status: 'granted' });
    Notifications.getExpoPushTokenAsync.mockResolvedValueOnce({ data: 'ExponentPushToken[abc123]' });

    const token = await registerForPushNotificationsAsync();

    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
    expect(notificationsApi.registerPushToken).toHaveBeenCalledWith({
      token: 'ExponentPushToken[abc123]',
      platform: expect.any(String),
    });
    expect(token).toBe('ExponentPushToken[abc123]');
  });

  test('returns null and skips backend registration when permission is denied', async () => {
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ status: 'denied' });
    Notifications.requestPermissionsAsync.mockResolvedValueOnce({ status: 'denied' });

    const token = await registerForPushNotificationsAsync();

    expect(notificationsApi.registerPushToken).not.toHaveBeenCalled();
    expect(token).toBeNull();
  });

  test('unregisterPushTokenAsync calls backend cleanup when token is provided', async () => {
    await unregisterPushTokenAsync('ExponentPushToken[abc123]');
    expect(notificationsApi.unregisterPushToken).toHaveBeenCalledWith({ token: 'ExponentPushToken[abc123]' });
  });
});
