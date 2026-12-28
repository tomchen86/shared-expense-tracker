import { Platform } from 'react-native';
import { Button, Host, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  font,
  frame,
} from '@expo/ui/swift-ui/modifiers';

export interface PageButtonProps {
  label: string;
  onPress: () => void;
}

/** The one button of a page, at its bottom and as wide as what stands above it. */
export function PageButton({ label, onPress }: PageButtonProps) {
  return (
    <Host ignoreSafeArea="all" matchContents={{ vertical: true }}>
      <Button
        onPress={onPress}
        modifiers={[
          buttonStyle(
            Number.parseInt(String(Platform.Version), 10) >= 26
              ? 'glassProminent'
              : 'borderedProminent',
          ),
          controlSize('large'),
          buttonBorderShape('capsule'),
          accessibilityLabel(label),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: 'headline' }),
            frame({ maxWidth: Number.MAX_SAFE_INTEGER }),
          ]}
        >
          {label}
        </Text>
      </Button>
    </Host>
  );
}
