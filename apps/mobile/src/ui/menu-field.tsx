import type { ReactElement } from 'react';

export interface MenuFieldOption {
  id: string;
  name: string;
  /** Shown under the name, such as what tells a store from others of its name (LEDGER-253.7). */
  detail?: string;
  /** The color of the dot in front of the name, for a category. */
  color?: string;
}

/**
 * A form row that opens a list of options: a system menu on iOS, a sheet on Android. What the row
 * shows, what the list holds, and what it reports. The row's accessible name is `<label>, <value>`.
 */
export interface MenuFieldProps {
  label: string;
  value: string;
  /** A custom button face, with its own size and its decoration hidden from screen readers. */
  trigger?: ReactElement;
  /** On Android, opens the sheet of a form row from a custom button too, and not a menu. */
  sheet?: boolean;
  /** The sheet's title on Android and the menu heading for a custom trigger on iOS. */
  title: string;
  /** Also show the title above the options of a standard iOS form row. */
  showMenuTitle?: boolean;
  /** Keeps the options in their order on iOS, where a menu that opens upwards turns it around. */
  fixedOrder?: boolean;
  disabled?: boolean;
  /** The color of the dot in front of the value, for a category. */
  dot?: string;
  options: MenuFieldOption[];
  /** The IDs of the options marked as selected. */
  selected: string[];
  /** Stays open when an option is pressed, for choosing several. */
  multiple?: boolean;
  /** The disabled row the menu shows when it has no options, on iOS. */
  empty?: string;
  /** A last row that is not an option, such as + Add New Category. */
  action?: { label: string; onPress: () => void };
  /** Opens the list as the row appears, on Android: a system menu can't be opened from code. */
  openOnMount?: boolean;
  onSelect: (id: string) => void;
  /**
   * Called as the list of a standard row opens: the sheet on Android, and on iOS at the touch
   * that opens the menu, which the menu itself never reports. A touch may also end without
   * opening it, and a screen reader opens it without a touch.
   */
  onOpen?: () => void;
  /**
   * Called once the list of a standard row closes: the sheet on Android, and on iOS the menu, as
   * it starts to close, whatever closes it. iOS calls it too as a touch on the row ends without
   * opening the menu, as a drag's does. Whether it does so for a screen reader is not known.
   */
  onClose?: () => void;
}

export { MenuField } from './menu-field.android';
