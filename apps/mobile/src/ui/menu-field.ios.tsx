import {
  StyleSheet,
  Text as NativeText,
  View,
  useWindowDimensions,
} from 'react-native';
import type { ComponentProps } from 'react';
import { useAssets } from 'expo-asset';
import { SymbolView } from 'expo-symbols';
import {
  Button,
  Host,
  Image,
  Label,
  Menu,
  Picker,
  Rectangle,
  Section,
  Text,
  Toggle,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  createViewModifierEventListener,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  menuActionDismissBehavior,
  menuIndicator,
  menuOrder,
  pickerStyle,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { CATEGORY_DOT_IMAGES } from './category-dot-images';
import { FadeText } from './fade-text';
import { useMessages } from './i18n/provider';
import { onMenuClose } from './menu-closing';
import type { MenuFieldOption, MenuFieldProps } from './menu-field';
import { useThemeColors } from './theme';
import { fontSizes, circle } from './sizes';

/**
 * React Native draws the row, so its height never depends on SwiftUI, and an invisible system menu
 * lies on top of it. A row that was itself a Host would have no height in a sheet's first layout,
 * and the sheet would cut off the bottom of the form.
 */
export function MenuField({
  label,
  value,
  title,
  showMenuTitle,
  fixedOrder = showMenuTitle,
  trigger,
  disabled = false,
  dot,
  options,
  selected,
  multiple = false,
  empty,
  action,
  onSelect,
  onOpen,
  onClose,
}: MenuFieldProps) {
  const t = useMessages();
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  return (
    // A press on a native view counts as unhandled: without a responder, a scroll view that keeps
    // the keyboard only for handled presses would blur the field, and the menu would open behind
    // the keyboard.
    <View
      onStartShouldSetResponder={() => true}
      onTouchStart={onOpen}
      style={trigger ? undefined : styles.row}
    >
      {trigger ?? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={[
            styles.visual,
            fontScale > 1.3 && styles.stacked,
            disabled && styles.disabled,
          ]}
        >
          <NativeText style={[styles.text, { color: colors.text }]}>
            {label}
          </NativeText>
          <View style={styles.value}>
            {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
            <FadeText
              containerStyle={styles.valueText}
              style={[styles.text, { color: colors.textMuted }]}
            >
              {value}
            </FadeText>
            <SymbolView
              name="chevron.up.chevron.down"
              size={13}
              tintColor={colors.textMuted}
            />
          </View>
        </View>
      )}
      <MenuOverlay
        accessibilityLabel={label + t('common.speechSeparator') + value}
        label={label}
        title={trigger || showMenuTitle ? title : undefined}
        fixedOrder={fixedOrder}
        disabled={disabled}
        options={options}
        selected={selected}
        multiple={multiple}
        empty={empty}
        action={action}
        onSelect={onSelect}
        onClose={onClose}
      />
    </View>
  );
}

/**
 * A system menu that no one sees until it is open: it lies over what React Native draws under it
 * and takes the presses on it. `onClose` is that of a MenuField.
 */
export function InvisibleMenu({
  modifiers: more = [],
  onClose,
  ...menu
}: Omit<ComponentProps<typeof Menu>, 'label'> &
  Pick<MenuFieldProps, 'onClose'>) {
  const modifiers = [
    ...(onClose ? [onMenuClose(onClose)] : []),
    buttonStyle('plain'),
    menuIndicator('hidden'),
    ...more,
  ];
  return (
    <Host ignoreSafeArea="all" style={StyleSheet.absoluteFill}>
      <Menu
        {...menu}
        modifiers={modifiers}
        // Expo UI's other views do this themselves; its Menu does not (58.0.27).
        {...createViewModifierEventListener(modifiers)}
        label={
          <Rectangle
            modifiers={[
              // eslint-disable-next-line no-restricted-syntax -- a hit area no one sees (ADR-0054).
              foregroundStyle('rgba(127,127,127,0.002)'),
              frame({
                maxWidth: Number.MAX_SAFE_INTEGER,
                maxHeight: Number.MAX_SAFE_INTEGER,
              }),
            ]}
          />
        }
      />
    </Host>
  );
}

/** The menu of a field's options. `accessibilityLabel` is what a screen reader reads for it. */
export function MenuOverlay({
  accessibilityLabel: name,
  label,
  title,
  disabled = false,
  options,
  selected,
  multiple = false,
  empty,
  action,
  onSelect,
  onClose,
  fixedOrder,
}: Pick<
  MenuFieldProps,
  | 'label'
  | 'disabled'
  | 'options'
  | 'selected'
  | 'multiple'
  | 'empty'
  | 'action'
  | 'onSelect'
  | 'onClose'
> & {
  accessibilityLabel: string;
  title?: string;
  fixedOrder?: boolean;
}) {
  const toggles = options.map((option) => (
    <Toggle
      key={option.id}
      label={option.name}
      isOn={selected.includes(option.id)}
      onIsOnChange={() => onSelect(option.id)}
    />
  ));
  // A system menu draws the second text of an item's label under the first, smaller and in
  // gray, but not in a Picker's option, which shows the first alone (iOS 26.5). So a menu
  // with a second line under an option is made of toggles, one on at most: a press on one
  // that is off chooses it, and the menu closes. The menu wraps a long second line, whatever
  // line limit the text is given (iOS 26.5).
  const marks = options.map((option) => (
    <Toggle
      key={option.id}
      isOn={selected[0] === option.id}
      onIsOnChange={(isOn) => {
        if (isOn) onSelect(option.id);
      }}
    >
      <Text>{option.name}</Text>
      {option.detail ? <Text>{option.detail}</Text> : null}
    </Toggle>
  ));
  const detailed = options.some((option) => option.detail);
  const picker = detailed ? (
    marks
  ) : (
    <Picker<string>
      label={title ? '' : label}
      selection={selected[0] ?? ''}
      onSelectionChange={onSelect}
      modifiers={[pickerStyle('inline')]}
    >
      {options.map((option) => (
        <PickerOption key={option.id} {...option} />
      ))}
    </Picker>
  );
  return (
    <InvisibleMenu
      onClose={onClose}
      modifiers={[
        menuActionDismissBehavior(multiple ? 'disabled' : 'automatic'),
        ...(fixedOrder ? [menuOrder('fixed')] : []),
        disabledModifier(disabled),
        accessibilityLabel(name),
      ]}
    >
      {multiple ? (
        title ? (
          <Section title={title}>{toggles}</Section>
        ) : (
          toggles
        )
      ) : options.length === 0 && empty ? (
        <Button label={empty} modifiers={[disabledModifier(true)]} />
      ) : title || detailed ? (
        // An inline picker draws the divider between it and what follows; toggles draw none
        // unless a section holds them.
        <Section title={title}>{picker}</Section>
      ) : (
        picker
      )}
      {action && <Button label={action.label} onPress={action.onPress} />}
    </InvisibleMenu>
  );
}

function PickerOption({ id, name, color }: MenuFieldOption) {
  const image = color && CATEGORY_DOT_IMAGES[color.toUpperCase()];
  if (image) return <DotOption id={id} name={name} image={image} />;
  return <Text modifiers={[tag(id)]}>{name}</Text>;
}

/** An option with a dot in front of it: a menu ignores a symbol's color, but keeps an image's. */
function DotOption({
  id,
  name,
  image,
}: {
  id: string;
  name: string;
  image: number;
}) {
  const [assets] = useAssets(image);
  const uri = assets?.[0].localUri;
  return (
    <Label
      title={name}
      modifiers={[tag(id)]}
      icon={uri ? <Image uiImage={uri} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, justifyContent: 'center' },
  visual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  disabled: { opacity: 0.4 },
  text: { fontSize: fontSizes.body },
  value: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  valueText: { flexShrink: 1 },
  dot: circle(12),
});
