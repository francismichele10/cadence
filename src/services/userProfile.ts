import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const USERNAME_KEY = 'cadence_username';

export async function getStoredUsername(): Promise<string | null> {
  try {
    if (Platform.OS !== 'web') {
      const value = await SecureStore.getItemAsync(USERNAME_KEY);
      return value && value.trim().length > 0 ? value.trim() : null;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(USERNAME_KEY);
      return value && value.trim().length > 0 ? value.trim() : null;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export async function saveStoredUsername(username: string): Promise<string> {
  const cleaned = username.trim();
  try {
    if (Platform.OS !== 'web') {
      await SecureStore.setItemAsync(USERNAME_KEY, cleaned);
    } else if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USERNAME_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function getUsernameInitials(username: string | null | undefined): string {
  if (!username || !username.trim()) return 'U';
  const parts = username.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}
