import { useLayoutEffect } from 'react';

// A link to a screen that comes while the welcome page is open (SHELL-145.1). Neither the tabs nor
// their stacks are there then, so Expo Router would open the screen alone, with no way back from it.

/** There while the page is open. */
let page: { link?: string } | undefined;

/** For the page: while it is open, the last link waits. One that nobody opened goes with the page. */
export function useKeepsLinks() {
  useLayoutEffect(() => {
    page = {};
    return () => {
      page = undefined;
    };
  }, []);
}

/** Whether `link` waits now, and nobody else is to open it. */
export function keepLink(link: string): boolean {
  if (!page) return false;
  page.link = link;
  return true;
}

export const keptLink = () => page?.link;
