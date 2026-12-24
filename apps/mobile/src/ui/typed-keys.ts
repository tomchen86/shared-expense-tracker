import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ kept: boolean }>('TypedKeys');

/**
 * Whether the keys typed while React Native writes a field's text back are kept (ADR-0093). Only
 * iOS loses them, so only there is a module that keeps them.
 */
export const typedKeysAreKept = native?.kept ?? false;
