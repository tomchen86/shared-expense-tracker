import { useRef, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

type Field = ComponentRef<typeof TextInput>;

/**
 * Keeps the cursor in a payer's amount field across Who Paid? (LEDGER-100.2). A payer's field
 * leaves the form while one payer is left, or while that payer is taken out, and can be back
 * before the list closes: the field that had the cursor then takes it again as it returns.
 * A field that is not back when the list closes leaves no field with the cursor.
 */
export function usePayerCursor() {
  const fields = useRef(new Map<string, Field>());
  const cursor = useRef<string>(undefined);
  return {
    /** The list is being opened: what an earlier opening remembered no longer counts. */
    opening() {
      cursor.current = undefined;
    },
    /** A row of the list was pressed: remember the payer whose field has the cursor now. */
    pressing() {
      for (const [id, field] of fields.current)
        if (field.isFocused()) cursor.current = id;
    },
    /** The ref of the field of the payer `id`. */
    field: (id: string) => (field: Field | null) => {
      if (!field) {
        fields.current.delete(id);
        return;
      }
      const returned = !fields.current.has(id) && cursor.current === id;
      fields.current.set(id, field);
      if (returned) {
        cursor.current = undefined;
        field.focus();
      }
    },
  };
}

export type PayerCursor = ReturnType<typeof usePayerCursor>;
