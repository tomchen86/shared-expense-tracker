import type { ComponentType, ReactElement } from 'react';
import type { ViewProps } from 'react-native';
import UntypedMaskedView from '@react-native-masked-view/masked-view';

// Its types look for React's beside the package, where pnpm has none.
export const MaskedView = UntypedMaskedView as unknown as ComponentType<
  ViewProps & { maskElement: ReactElement }
>;
