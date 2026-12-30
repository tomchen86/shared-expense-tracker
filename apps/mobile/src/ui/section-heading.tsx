import { Text, type TextProps } from 'react-native';
import { useHeadingLook } from './heading-look';

/**
 * The line above a block that names it (SHELL-160.1). The space around it is the screen's, given
 * as `style`. Beside something on one line, let it shrink there, so that it wraps.
 */
export function SectionHeading({ style, ...props }: TextProps) {
  return (
    <Text
      {...props}
      accessibilityRole="header"
      style={[useHeadingLook(), style]}
    />
  );
}
