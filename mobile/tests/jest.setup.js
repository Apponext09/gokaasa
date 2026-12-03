// Required by React 19's test renderers so state updates inside tests are correctly tracked as
// act()-wrapped; without this, @testing-library/react-native's renderHook silently fails.
global.IS_REACT_ACT_ENVIRONMENT = true;

// Lightweight mock for react-native-webview across all test suites
jest.mock('react-native-webview', () => {
  const React = require('react');
  return { WebView: (props) => React.createElement('WebViewStub', props) };
});

// Lightweight mock for FadeSlideIn across all test suites to avoid useNativeDriver timer issues in Node/Jest
jest.mock('../src/components/FadeSlideIn.js', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    FadeSlideIn: ({ children, style }) => React.createElement(View, { style }, children),
  };
});

// Lightweight mock for expo-speech-recognition across all test suites
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: jest.fn(() => true),
    requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

// Lightweight mocks for expo-notifications and expo-device across test suites
jest.mock('expo-device', () => ({
  isDevice: true,
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { MAX: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve()),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'undetermined' })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'denied' })),
  getExpoPushTokenAsync: jest.fn(() => Promise.resolve({ data: 'ExponentPushToken[test-token]' })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// Lightweight mock for expo-location across test suites
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'denied' })),
  requestForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'denied' })),
  getCurrentPositionAsync: jest.fn(() => Promise.resolve({ coords: { latitude: 19.076, longitude: 72.8777 } })),
}));

