import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const GEMINI_KEY_STORAGE = 'michele_gemini_api_key';

let inMemoryFallbackKey: string | null = null;

export async function getGeminiApiKey(): Promise<string | null> {
  const envKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (inMemoryFallbackKey) return inMemoryFallbackKey;

  if (Platform.OS !== 'web') {
    try {
      const stored = await SecureStore.getItemAsync(GEMINI_KEY_STORAGE);
      if (stored && stored.trim().length > 0) {
        return stored.trim();
      }
    } catch {
      // Ignore secure store errors and fall back to env var
    }
  } else if (typeof window !== 'undefined' && window.localStorage) {
    const webKey = window.localStorage.getItem(GEMINI_KEY_STORAGE);
    if (webKey && webKey.trim().length > 0) return webKey.trim();
  }

  return envKey && envKey.length > 0 ? envKey : null;
}

export async function saveGeminiApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  inMemoryFallbackKey = trimmed.length > 0 ? trimmed : null;

  if (Platform.OS !== 'web') {
    if (trimmed.length > 0) {
      await SecureStore.setItemAsync(GEMINI_KEY_STORAGE, trimmed);
    } else {
      await SecureStore.deleteItemAsync(GEMINI_KEY_STORAGE);
    }
  } else if (typeof window !== 'undefined' && window.localStorage) {
    if (trimmed.length > 0) {
      window.localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    } else {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  }
}
