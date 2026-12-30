import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether Reduce Motion is on, also when it is switched while the screen is open. It is
 * taken to be on until the system has answered, so nothing moves that should not.
 */
export function useReduceMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let switched = false;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (on) => {
        switched = true;
        setReduced(on);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => {
        if (!switched) setReduced(on);
      },
      () => undefined,
    );
    return () => subscription.remove();
  }, []);
  return reduced;
}
