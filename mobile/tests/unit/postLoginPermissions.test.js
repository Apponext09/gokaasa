import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { registerForPushNotificationsAsync } from '../../src/utils/pushNotifications.js';
import { runPostLoginPermissions } from '../../src/utils/postLoginPermissions.js';

jest.mock('../../src/utils/pushNotifications.js', () => ({
  registerForPushNotificationsAsync: jest.fn(),
}));

describe('postLoginPermissions', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  test('requests Location first and only requests Notifications after Location resolves', async () => {
    const order = [];
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'undetermined' });
    Location.requestForegroundPermissionsAsync.mockImplementationOnce(async () => {
      order.push('location');
      return { status: 'granted' };
    });
    registerForPushNotificationsAsync.mockImplementationOnce(async () => {
      order.push('notifications');
      return 'ExponentPushToken[abc]';
    });

    const result = await runPostLoginPermissions();

    expect(order).toEqual(['location', 'notifications']);
    expect(result).toEqual({ locationStatus: 'granted', pushToken: 'ExponentPushToken[abc]' });
  });

  test('still requests Notifications after user denies Location', async () => {
    const order = [];
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'undetermined' });
    Location.requestForegroundPermissionsAsync.mockImplementationOnce(async () => {
      order.push('location');
      return { status: 'denied' };
    });
    registerForPushNotificationsAsync.mockImplementationOnce(async () => {
      order.push('notifications');
      return 'ExponentPushToken[abc]';
    });

    const result = await runPostLoginPermissions();

    expect(order).toEqual(['location', 'notifications']);
    expect(result).toEqual({ locationStatus: 'denied', pushToken: 'ExponentPushToken[abc]' });
  });

  test('does not re-prompt Location when already granted, and proceeds to Notifications', async () => {
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted' });
    registerForPushNotificationsAsync.mockResolvedValueOnce('ExponentPushToken[abc]');

    const result = await runPostLoginPermissions();

    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(registerForPushNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ locationStatus: 'granted', pushToken: 'ExponentPushToken[abc]' });
  });
});
