import { useMessages } from './i18n/provider';
import { useEffect, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { GroupedSection } from './grouped-section';
import { MaterialMenu } from './material-menu.android';
import type { MenuFieldOption, MenuFieldProps } from './menu-field';
import { Sheet } from './sheet';
import { useThemeColors } from './theme';
import { fontSizes, circle } from './sizes';

export function MenuField(props: MenuFieldProps) {
  const t = useMessages();
  if (!props.trigger || props.sheet) return <SheetField {...props} />;
  return (
    <MaterialMenu {...props}>
      {(open) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            props.label + t('common.speechSeparator') + props.value
          }
          disabled={props.disabled}
          onPress={open}
        >
          {props.trigger}
        </Pressable>
      )}
    </MaterialMenu>
  );
}

function SheetField({
  label,
  value,
  title,
  trigger,
  disabled = false,
  dot,
  options,
  selected,
  multiple = false,
  action,
  openOnMount = false,
  onSelect,
  onOpen,
  onClose,
}: MenuFieldProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(openOnMount);
  useEffect(() => {
    if (open) Keyboard.dismiss();
  }, [open]);
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + t('common.speechSeparator') + value}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          setOpen(true);
          onOpen?.();
        }}
        style={
          trigger ? undefined : [styles.row, fontScale > 1.3 && styles.stacked]
        }
      >
        {trigger ?? (
          <>
            <Text style={[styles.text, { color: colors.text }]}>{label}</Text>
            <View style={styles.value}>
              {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
              <Text style={[styles.valueText, { color: colors.textMuted }]}>
                {value}
              </Text>
            </View>
          </>
        )}
      </Pressable>
      <Sheet
        visible={open}
        title={title}
        onClose={close}
        cancel={
          multiple ? undefined : { label: t('common.cancel'), onPress: close }
        }
        confirm={
          multiple ? { label: t('common.done'), onPress: close } : undefined
        }
      >
        <GroupedSection>
          {options.map((option) => (
            <OptionRow
              key={option.id}
              {...option}
              selected={selected.includes(option.id)}
              onPress={() => {
                onSelect(option.id);
                if (!multiple) close();
              }}
            />
          ))}
          {action && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={action.label}
              onPress={() => {
                close();
                action.onPress();
              }}
              style={styles.row}
            >
              <Text style={[styles.text, { color: colors.accent }]}>
                {action.label}
              </Text>
            </Pressable>
          )}
        </GroupedSection>
      </Sheet>
    </>
  );
}

function OptionRow({
  name,
  detail,
  color,
  selected,
  onPress,
}: MenuFieldOption & { selected: boolean; onPress: () => void }) {
  const t = useMessages();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        detail ? name + t('common.speechSeparator') + detail : name
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.option}>
        {color && <View style={[styles.dot, { backgroundColor: color }]} />}
        <View style={styles.names}>
          <Text style={[styles.text, { color: colors.text }]}>{name}</Text>
          {detail && (
            <Text
              numberOfLines={2}
              style={[styles.detail, { color: colors.textMuted }]}
            >
              {detail}
            </Text>
          )}
        </View>
      </View>
      {selected && <Text style={{ color: colors.accent }}>✓</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 54,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  text: { fontSize: fontSizes.body },
  value: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  option: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // The name, and under it the option's detail, such as a store's address, on at most two
  // lines.
  names: { flexShrink: 1, gap: 2 },
  detail: { fontSize: fontSizes.footnote },
  valueText: { flexShrink: 1, fontSize: fontSizes.body },
  dot: circle(12),
});
