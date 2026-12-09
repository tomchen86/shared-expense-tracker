export const formPresentation = {
  animation: 'slide_from_bottom' as const,
  presentation: 'modal' as const,
  headerShown: true,
};

export const formScrollInsetAdjustment = 'automatic' as const;

export const sheetLayout = undefined;

/** Android's sheets are full screens with the header above their content. */
export const contentUnderSheetTitle = false;
