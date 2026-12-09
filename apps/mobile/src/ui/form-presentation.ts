export const formPresentation = {
  animation: 'slide_from_bottom' as const,
  presentation: 'modal' as const,
  headerShown: true,
};

export const formScrollInsetAdjustment = 'automatic' as const;

/** Android's sheets are full screens with the header above their content, and no glass. */
export const liquidGlass = false;

/** Nothing runs under Android's header, so nothing makes room for it. */
export function TitleSpace() {
  return null;
}
