import { Platform } from 'react-native';

/** The system of the phone that the app runs on. */
export const phoneSystem = Platform.OS === 'android' ? 'android' : 'ios';
