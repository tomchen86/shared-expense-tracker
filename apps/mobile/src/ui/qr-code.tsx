import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import {
  Image,
  PixelRatio,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { toQR } from 'toqr';

// toqr's ECLevel is a const enum, not exported at runtime.
const HIGH = 2;

/** A save must wait for the logo's first load, even for a bundled asset. */
export function useInvitePaper() {
  const view = useRef<ComponentRef<typeof View>>(null);
  const logo = useRef<Promise<boolean> | null>(null);
  return { view, logo };
}

type InvitePaper = ReturnType<typeof useInvitePaper>;

type QrCodeProps = { value: string } & (
  | { accessibilityLabel: string; invite?: never }
  // An invite is labelled by its enclosing resize button.
  | {
      accessibilityLabel?: never;
      invite: { paper: InvitePaper; enlarged: boolean; width?: number };
    }
);

export function QrCode({ value, accessibilityLabel, invite }: QrCodeProps) {
  const correction = invite ? HIGH : undefined;
  const matrix = useMemo(() => toQR(value, correction), [value, correction]);
  const side = Math.sqrt(matrix.length);
  const { width } = useWindowDimensions();
  const available = Math.min(width - 40, invite?.width ?? width);
  const limit = invite?.enlarged
    ? Math.min(440, available)
    : Math.min(240, invite ? available * 0.76 : available);
  // Align modules to physical pixels and leave four white modules on every side.
  const density = PixelRatio.get();
  const cell =
    Math.max(1, Math.floor((limit * density) / (side + 8))) / density;
  const size = (side + 8) * cell;
  const ink = useMemo(() => {
    const runs = [];
    for (let row = 0; row < side; row++) {
      for (let col = 0; col < side;) {
        const start = col++;
        if (!matrix[row * side + start]) continue;
        while (col < side && matrix[row * side + col]) col++;
        runs.push(
          <View
            key={row * side + start}
            style={[
              styles.ink,
              {
                top: (row + 4) * cell,
                left: (start + 4) * cell,
                width: (col - start) * cell,
                height: cell,
              },
            ]}
          />,
        );
      }
    }
    return runs;
  }, [matrix, side, cell]);
  return (
    <View
      ref={invite?.paper.view}
      collapsable={invite ? false : undefined}
      accessible={!invite}
      accessibilityRole={invite ? undefined : 'image'}
      accessibilityLabel={accessibilityLabel}
      style={[styles.paper, { width: size, height: size }]}
    >
      {ink}
      {invite && (
        <InviteLogo
          size={size}
          side={side}
          cell={cell}
          load={invite.paper.logo}
        />
      )}
    </View>
  );
}

function InviteLogo({
  size,
  side,
  cell,
  load,
}: {
  size: number;
  side: number;
  cell: number;
  load: InvitePaper['logo'];
}) {
  const finish = useRef<(ok: boolean) => void>(null);
  useEffect(
    () => () => {
      finish.current?.(false);
      load.current = null;
    },
    [load],
  );
  // Only the first load is worth a wait: neither platform loads the logo again at a new size. A
  // wait begun later might never end, because iOS reports loadStart after the result when the
  // request finished before the view mounted.
  const settle = (ok: boolean) => {
    finish.current?.(ok);
    load.current = Promise.resolve(ok);
  };
  // Cover an odd number of whole modules. The artwork occupies the middle
  // half of the transparent adaptive icon. Leave a white module around it.
  const backing = (2 * Math.floor(side / 10) + 1) * cell;
  const icon = (backing - 2 * cell) * 2;
  const centre = (length: number) => ({
    width: length,
    height: length,
    top: (size - length) / 2,
    left: (size - length) / 2,
  });
  return (
    <>
      <View style={[styles.backing, centre(backing)]} />
      <Image
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={require('../../assets/android-foreground.png')}
        accessible={false}
        fadeDuration={0}
        onLoadStart={() => {
          load.current ??= new Promise((resolve) => {
            finish.current = resolve;
          });
        }}
        onLoad={() => settle(true)}
        onError={() => settle(false)}
        style={[styles.icon, centre(icon)]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // Black on white in Light and Dark Mode alike, or a scanner cannot read it (ADR-0054).
  paper: { alignSelf: 'center', backgroundColor: 'white' },
  ink: { position: 'absolute', backgroundColor: 'black' },
  backing: { position: 'absolute', backgroundColor: 'white' },
  icon: { position: 'absolute' },
});
