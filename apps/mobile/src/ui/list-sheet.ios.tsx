import { GroupedSection } from './grouped-section';
import type { ListSheetProps } from './list-sheet';
import { Sheet } from './sheet';

/**
 * A sheet with a title, Cancel and one section of rows, as the app's other sheets (SHELL-67.5):
 * the title and Cancel on the sheet, with no separator, and the section drawn as the sheet does.
 * Rows read their colours inside it, so they follow its look.
 */
export function ListSheet({
  visible,
  title,
  cancel,
  onClose,
  dismissible = true,
  children,
}: ListSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={title}
      cancel={cancel}
      dismissible={dismissible}
      onClose={onClose}
    >
      <GroupedSection>{children}</GroupedSection>
    </Sheet>
  );
}
