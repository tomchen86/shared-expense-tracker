import Constants from 'expo-constants';

// Expo embeds the public config in both release builds, including offline.
export function appName(): string {
  const name = Constants.expoConfig?.name;
  if (!name) throw new Error('Missing Expo display name');
  return name;
}
