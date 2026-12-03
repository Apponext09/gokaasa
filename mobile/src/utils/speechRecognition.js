import { requireOptionalNativeModule } from 'expo-modules-core';

let speechPkg = null;
try {
  const hasNative =
    typeof requireOptionalNativeModule === 'function'
      ? Boolean(requireOptionalNativeModule('ExpoSpeechRecognition'))
      : false;
  if (hasNative || process.env.JEST_WORKER_ID) {
    speechPkg = require('expo-speech-recognition');
  }
} catch {
  speechPkg = null;
}

export const isSpeechModuleAvailable = Boolean(speechPkg?.ExpoSpeechRecognitionModule);
export const ExpoSpeechRecognitionModule = speechPkg?.ExpoSpeechRecognitionModule ?? null;

export function useSafeSpeechRecognitionEvent(eventName, listener) {
  if (speechPkg?.useSpeechRecognitionEvent) {
    speechPkg.useSpeechRecognitionEvent(eventName, listener);
  }
}
