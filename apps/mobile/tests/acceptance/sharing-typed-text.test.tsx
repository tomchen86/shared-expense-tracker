import {
  BRISBANE_LINK,
  NEW_MEMBER,
  brisbaneInvites,
  chosen,
  eachTestGetsAJoiningPhone,
  lastRequest,
  nameField,
  openLink,
  send,
  startAs,
  typeName,
} from './sharing-join-app';

// What the join form does with a control character pasted into its name field (issue
// #372): it takes the character out at once, as every field whose text is saved does
// (shell-typed-text.test.tsx), so the request the phone sends names the person without
// it. A member's phone treats a request whose name holds one as unreadable
// (SHARING-191.3), and no phone applies the event of a member named with one
// (SYNC-468.1).
//
// Runs on iOS, as sharing-join.test.tsx does: the whole app on a phone with no group and
// no device identity, with Brisbane's invite and card on the API behind `fetch`.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

eachTestGetsAJoiningPhone('sharing-typed-text-');

test('[SHELL-76.1] [SHARING-135.2] takes NUL and a tab out of a name pasted into the join form, and sends the request under the name without them', async () => {
  brisbaneInvites();
  // Another name is saved, so the form's name is the one pasted.
  await startAs('Dee');
  await openLink(BRISBANE_LINK);

  await typeName('Da\u0000na\t');

  expect(nameField().props.value).toBe('Dana');
  expect(chosen()).toEqual([NEW_MEMBER]);
  await send();
  expect(lastRequest()).toMatchObject({ name: 'Dana', memberId: null });
});
