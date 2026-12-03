import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { registerForPushNotificationsAsync } from './pushNotifications.js';

const LOCATION_PROMPTED_KEY = 'gokaasa.locationPromptedAfterLogin';

export async function ensureLocationPermissionAfterLogin() {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status === 'granted') return 'granted';
  if (status !== 'undetermined') return status;

  const alreadyPrompted = await AsyncStorage.getItem(LOCATION_PROMPTED_KEY);
  if (alreadyPrompted) return status;

  await AsyncStorage.setItem(LOCATION_PROMPTED_KEY, '1');
  const res = await Location.requestForegroundPermissionsAsync();
  return res?.status ?? 'denied';
}

/**
 * Runs post-login OS permission prompts strictly in sequence:
 * 1) Location permission (waits until user selects Allow or Don't Allow)
 * 2) Notifications permission + Expo push token registration
 */
export async function runPostLoginPermissions() {
  let locationStatus = 'undetermined';
  try {
    locationStatus = await ensureLocationPermissionAfterLogin();
  } catch {
    // Location failure must never block push notification registration
  }

  let pushToken = null;
  try {
    pushToken = await registerForPushNotificationsAsync();
  } catch {
    // Best-effort registration
  }

  return { locationStatus, pushToken };
}
