import { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { toLocalDate } from '@shared-expense/domain';
import type { DateFieldProps } from './date-field';
import { useThemeColors } from './theme';
import { formatDay } from './i18n/formats';
import { useLocale } from './i18n/provider';
import { fontSizes } from './sizes';

export function DateField({
  label,
  value,
  maximumDate,
  disabled = false,
  bare = false,
  onChange,
}: DateFieldProps) {
  const { fontScale } = useWindowDimensions();
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const date = new Date(`${value}T12:00:00`);
  const formattedDate = formatDay(
    new Date(`${value}T00:00:00Z`),
    useLocale(),
    'UTC',
  );
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: formattedDate }}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={
          bare
            ? { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' }
            : {
                minHeight: 54,
                padding: 16,
                flexDirection: fontScale > 1.3 ? 'column' : 'row',
                justifyContent: 'space-between',
              }
        }
      >
        {!bare && (
          <Text style={{ color: colors.text, fontSize: fontSizes.body }}>
            {label}
          </Text>
        )}
        <Text
          style={{
            color: bare ? colors.text : colors.textMuted,
            fontSize: fontSizes.body,
          }}
        >
          {formattedDate}
        </Text>
      </Pressable>
      {open && !disabled && (
        <DateTimePicker
          value={date}
          maximumDate={new Date(`${maximumDate}T23:59:59.999`)}
          mode="date"
          onDismiss={() => setOpen(false)}
          onValueChange={(_, date) => {
            setOpen(false);
            onChange(
              toLocalDate(
                date,
                Intl.DateTimeFormat().resolvedOptions().timeZone,
              ),
            );
          }}
        />
      )}
    </View>
  );
}
