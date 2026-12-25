import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';

/**
 * Opens one form for taps that come together, as on two rows, or on a row and on + (LEDGER-730.1).
 * When the second comes, React has not drawn the first one's form yet, so only a ref can tell. The
 * next tap counts once the screen is in front again, or as soon as `isWanted` says that nothing
 * opens.
 */
export function useOneForm() {
  const navigation = useNavigation();
  const isOpening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      isOpening.current = false;
    }, []),
  );
  return (open: () => void, isWanted?: () => Promise<boolean>) => {
    if (isOpening.current) return;
    isOpening.current = true;
    if (!isWanted) open();
    else
      void isWanted().then((wanted) => {
        // Nor over what the user has opened before the answer came, such as an expense.
        if (wanted && navigation.isFocused()) open();
        else isOpening.current = false;
      });
  };
}
