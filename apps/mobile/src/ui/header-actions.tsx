import type { ButtonHint, HeldAction } from './held-actions';

export interface HeaderAction {
  /** The text of an iOS button or of a menu item, and the accessible name. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /**
   * A menu item's extra text, such as a count: its subtitle on iOS, and the end of its row
   * in Android's list dialog, whose name it joins (SHELL-48.3).
   */
  detail?: string;
}

/** An option of a choice menu; `selected` marks the current one. */
export interface HeaderChoice {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export interface HeaderActionsProps {
  cancel?: HeaderAction;
  confirm?: HeaderAction;
  edit?: HeaderAction;
  /** A + button, whose accessible name is the action's label. */
  add?: HeaderAction;
  /** A filter button (SHELL-72.3), whose accessible name is the action's label; left of the menu. */
  filter?: HeaderAction & { active?: boolean };
  /**
   * A scan button (SHELL-114.1), whose accessible name is the action's label; left of confirm.
   * Holding it offers `held` in this order, and nothing while the button is disabled.
   */
  scan?: HeaderAction & { held: HeldAction[]; hint?: ButtonHint };
  /**
   * The other actions, any number of them, in a menu named `label`: the accessible name of
   * its button and the title of Android's list dialog (SHELL-48.3). `badge` puts a dot on
   * the button, which is then named `badgeLabel` (GROUPS-175.3).
   */
  menu?: {
    label: string;
    actions: HeaderAction[];
    badge?: boolean;
    badgeLabel?: string;
    hint?: ButtonHint;
  };
  /** Whether the screen has a search, whose button Android puts to the right of all of these. */
  search?: boolean;
  /**
   * A choice menu (SHELL-54.1, SHELL-55.1): `label` is its accessible name and the
   * title of its Android dialog, `title` the title of the iOS menu, `icon` an SF
   * Symbol on iOS and a Material Symbol on Android; at most three options.
   */
  choices?: {
    label: string;
    title: string;
    icon: { ios: string; android: string };
    options:
      [HeaderChoice, HeaderChoice] | [HeaderChoice, HeaderChoice, HeaderChoice];
  };
}

/** Puts the actions in the header of the screen that renders it. */
export { HeaderActions } from './header-actions.android';
