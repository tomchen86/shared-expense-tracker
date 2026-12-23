import { useEffect, useId, useState } from 'react';

/**
 * Passes a value to the screen a link opens, one that does not belong in a URL, such as what the
 * user searched for or filtered by. The link has only the ID of the screen that sent the value,
 * which lasts as long as that screen does: the opened one finds it again after a read error, and
 * the same link opened from elsewhere finds none.
 */
export function handoff<T>() {
  const sent = new Map<string, T>();
  return {
    /** Gives a function that sends a value and returns the ID for the link. */
    useSend() {
      const id = useId();
      useEffect(
        () => () => {
          sent.delete(id);
        },
        [id],
      );
      return (value: T) => {
        sent.set(id, value);
        return id;
      };
    },
    /** The value the link's ID stood for when the screen opened. */
    useReceived(id: string | undefined) {
      const [value] = useState(() =>
        id === undefined ? undefined : sent.get(id),
      );
      return value;
    },
  };
}
