import { Switch as NativeSwitch, type SwitchProps } from 'react-native';
import { useSwitchColors } from './theme';

/**
 * Android's switch with its colors given. Without them AppCompat reads its theme's once for as
 * long as the app runs, and a change of appearance leaves the old ones (SHELL-165.1).
 */
export function Switch(props: SwitchProps) {
  const colors = useSwitchColors();
  const off = props.disabled ? colors.trackDisabled : colors.track;
  const on = props.disabled ? colors.trackDisabled : colors.trackOn;
  const thumb = props.value ? colors.thumbOn : colors.thumb;
  return (
    <NativeSwitch
      {...props}
      thumbColor={props.disabled ? colors.thumbDisabled : thumb}
      trackColor={{ false: off, true: on }}
    />
  );
}
