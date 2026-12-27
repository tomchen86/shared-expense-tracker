import { useEffect } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { nativeStatusBarStyle } from '../ui/appearance';
import type { LabelKey } from '../ui/i18n';
import { useMessages } from '../ui/i18n/provider';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { PageButton } from '../ui/page-button';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useKeepsLinks } from './page-links';

/** What a row of the page tells of. */
export type WelcomeRow = 'add' | 'share' | 'scan' | 'record';

const ROWS: Record<
  WelcomeRow,
  { icon: SymbolViewProps['name']; name: LabelKey; text: LabelKey }
> = {
  add: {
    icon: { ios: 'plus', android: 'add' },
    name: 'welcome.add',
    text: 'welcome.addText',
  },
  share: {
    icon: { ios: 'person.3', android: 'groups' },
    name: 'welcome.share',
    text: 'welcome.shareText',
  },
  scan: {
    icon: { ios: 'doc.viewfinder', android: 'document_scanner' },
    name: 'scan.setting',
    text: 'welcome.scanText',
  },
  record: {
    icon: { ios: 'creditcard', android: 'payments' },
    name: 'recording.setting',
    text: 'welcome.recordText',
  },
};

/**
 * What the app can do, as the welcome page of iOS's own apps (docs/design.md): the rows scroll, and the
 * button stays under them (SHELL-148.1).
 */
export function WelcomePage({
  rows,
  onContinue,
}: {
  rows: readonly WelcomeRow[];
  onContinue: () => void;
}) {
  const t = useMessages();
  useKeepsLinks();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // The navigator, which does this for every other screen, is not there yet. A `<StatusBar>` would put
  // Android's own white icons back when the page goes, after the navigator has set its style.
  const statusBarStyle = nativeStatusBarStyle(useColorScheme());
  useEffect(() => {
    if (statusBarStyle) StatusBar.setBarStyle(`${statusBarStyle}-content`);
  }, [statusBarStyle]);
  // Beside an icon, the longest words of larger text do not fit on a line.
  const isStacked = useWindowDimensions().fontScale > 1.3;
  const side = isStacked ? styles.sideOfLargeText : styles.side;
  return (
    <View
      style={[
        styles.page,
        // Outside what scrolls, so that no text passes under the clock. The sides are for a phone that
        // is turned, whose camera or bar is there.
        {
          backgroundColor: colors.surface,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[styles.content, side]}
      >
        <Text
          accessibilityRole="header"
          dynamicTypeRamp="title2"
          style={[styles.title, { color: colors.text }]}
        >
          {t('welcome.title')}
        </Text>
        {rows.map((row) => {
          const { icon, name, text } = ROWS[row];
          return (
            <View
              key={row}
              accessible
              accessibilityLabel={[t(name), t(text)].join(
                t('common.speechSeparator'),
              )}
              style={[styles.row, isStacked && styles.stacked]}
            >
              <View style={styles.icon}>
                <SymbolView
                  name={icon}
                  tintColor={colors.accent}
                  size={36}
                  // Wide as it is, this one would be small and thin in the frame of the others.
                  weight={row === 'share' ? 'semibold' : 'regular'}
                  style={
                    materialSymbolFrame ??
                    (row === 'share' && { width: 44, height: 28 })
                  }
                />
              </View>
              <View style={!isStacked && styles.words}>
                <Text
                  dynamicTypeRamp="headline"
                  lineBreakStrategyIOS="standard"
                  style={[styles.name, { color: colors.text }]}
                >
                  {t(name)}
                </Text>
                <Text
                  dynamicTypeRamp="body"
                  lineBreakStrategyIOS="standard"
                  style={[styles.text, { color: colors.textMuted }]}
                >
                  {t(text)}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View
        style={[
          styles.button,
          side,
          { paddingBottom: Math.max(insets.bottom, 16) + 4 },
        ]}
      >
        <PageButton label={t('common.continue')} onPress={onContinue} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingTop: 78, paddingBottom: 16 },
  side: { paddingHorizontal: 38 },
  sideOfLargeText: { paddingHorizontal: 20 },
  title: {
    fontSize: fontSizes.title2,
    lineHeight: 28,
    fontWeight: 'bold',
    marginBottom: 9,
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 14 },
  stacked: { flexDirection: 'column' },
  icon: { minWidth: 48, alignItems: 'center' },
  words: { flex: 1 },
  name: { fontSize: fontSizes.body, lineHeight: 22, fontWeight: '600' },
  text: { fontSize: fontSizes.body, lineHeight: 22 },
  button: { paddingTop: 12 },
});
