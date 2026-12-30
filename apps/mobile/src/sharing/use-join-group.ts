import type { LabelKey } from '../ui/i18n';
import { message as currentMessage } from '../ui/i18n/provider';
import { onLanguageChosen } from '../ui/i18n/language-choice';
import { phoneSettings } from '../ui/use-display-locale';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Alert, AppState } from 'react-native';
import { useLocalDatabase, useLocalIdentity, useStartedOn } from '../shell';
import { localDataReplacements } from '../sync/replacements';
import { listenForDoorbell } from './doorbell-signal';
import type { InviteCredentials } from './invite-card';
import { onInviteLink } from './invite-links';
import { askJoinResult, type JoinResult } from './join-decisions';
import {
  cannotUse,
  groupForLink,
  offline,
  parseInviteLink,
  readJoinInvite,
  wentWrong,
  type CardUnread,
  type InviteNotice,
  type JoinCard,
  type JoinCopy,
} from './join-invite';
import { askWith } from './join-questions';
import {
  alreadyIn,
  cancelJoinRequest,
  connectAgain,
  endedRequestAt,
  forgetEndedRequest,
  listJoinRequests,
  renewBeforeCopyConfirmation,
  sendJoinRequest,
  type CancelResult,
  type EndedJoinRequest,
  type JoinRequest,
  type SendResult,
} from './join-requests';
import { requestByCode, stateOf } from './own-requests';
import { offerNotifications, refreshPushToken } from './push-token';
import { navigateToGroup, usePushTaps } from './use-push-taps';

export interface FormPage {
  kind: 'form';
  card: JoinCard;
  link: InviteCredentials;
  /** The copy of the group this phone holds, which an approval replaces (SHARING-226.5). */
  copy?: JoinCopy;
  /** The request is being stored: a failure brings the form back as it was. */
  preparing?: boolean;
  /** The request whose choice no longer fits the card, when the form is to choose again. */
  again?: JoinRequest;
}

type Page =
  | (InviteNotice & { link?: InviteCredentials })
  | { kind: 'loading' | 'sending' }
  | FormPage
  | {
      kind: 'request';
      request: JoinRequest;
      reason?: LabelKey;
      link: InviteCredentials;
      /** The request as the local data holds it, when `request` is a new choice for it. */
      stored?: JoinRequest;
    }
  | {
      kind: 'approved';
      request: JoinRequest;
      link: InviteCredentials;
      /** Why joining did not finish; nothing while the phone is joining. */
      reason?: 'no-answer' | 'update-needed' | 'failed';
    }
  | { kind: 'ended'; request: EndedJoinRequest; link: InviteCredentials };

export const RequestCardsContext = createContext<{
  revision: number;
  openRequest: (request: JoinRequest | EndedJoinRequest) => void;
} | null>(null);

export function useRequestCards() {
  return useContext(RequestCardsContext)!;
}

export function useJoinGroup() {
  const db = useLocalDatabase();
  const startedOn = useStartedOn();
  const { userId } = useLocalIdentity();
  const [page, setPage] = useState<Page | null>(null);
  const [revision, changed] = useReducer((n: number) => n + 1, 0);
  // A fresh object identifies each opening, even when the same link is reopened.
  const active = useRef<InviteCredentials | undefined>(undefined);
  // The questions whose answers this screen shows, also one that was on its way before an
  // import started the screen again.
  const [followed] = useState(() => new WeakSet<Promise<JoinResult>>());
  // The card each request's last question read, for the form that chooses again, or why
  // it read none. In memory only (SHARING-212.3).
  const [cards] = useState(() => new Map<string, JoinCard | CardUnread>());
  const close = useCallback(() => {
    active.current = undefined;
    setPage(null);
  }, []);

  const read = useCallback(
    async (link: InviteCredentials) => {
      setPage({ kind: 'loading' });
      const next = await readJoinInvite(db, link).catch((): InviteNotice => ({
        kind: 'notice',
        message: wentWrong,
        retry: true,
      }));
      if (active.current !== link) return;
      if (next.kind === 'group') {
        close();
        navigateToGroup(next.group);
      } else setPage({ ...next, link });
    },
    [db, close],
  );

  /**
   * What Join Group shows for a request the local data holds (SHARING-225.2). `asked`
   * is the answer to the question about it, once there is one.
   */
  const pageFor = useCallback(
    (
      request: JoinRequest,
      link: InviteCredentials,
      asked?: JoinResult,
      afterSend = false,
    ): Page => {
      if (request.outcome === 'approved') {
        const reason =
          asked?.outcome === 'approved'
            ? asked.reason
            : asked?.outcome === 'no-answer' || asked?.outcome === 'failed'
              ? asked.outcome
              : undefined;
        return { kind: 'approved', request, link, reason };
      }
      if (request.outcome === 'choose-again') {
        const card = cards.get(request.code);
        if (typeof card === 'object')
          return { kind: 'form', card, link, again: request };
        // The form shows the card as it is now, which only the question reads.
        if (!asked) return { kind: 'loading' };
        const noAnswer =
          asked.outcome === 'no-answer' ||
          (asked.outcome !== 'failed' && card === 'no-answer');
        return {
          kind: 'notice',
          message: noAnswer ? offline : wentWrong,
          retry: true,
          link,
        };
      }
      // A question that follows a refusal as a member, and finds nothing out (SHARING-140.2).
      const reason = !afterSend
        ? undefined
        : asked?.outcome === 'no-answer'
          ? connectAgain
          : wentWrong;
      return { kind: 'request', request, link, reason };
    },
    [cards],
  );

  /**
   * Asks once what became of the request under `code` (SHARING-210.2), unless it is on
   * its way or being cancelled; a question that is on its way already is the one waited
   * for. Then shows the answer, when Join Group shows that request.
   */
  const askAbout = useCallback(
    async (code: string, afterSend = false) => {
      const isBusy = () => {
        const { sending, cancelling } = stateOf(db, code);
        return Boolean(sending ?? cancelling);
      };
      if (isBusy()) return;
      // Before the question: a request that ends keeps its place, and loses its code.
      const before = requestByCode(db, code).catch(() => undefined);
      const job = askJoinResult(db, code, {
        // A card that was read stays, whatever a later question reads.
        onCard: (card) => {
          if (typeof card === 'object' || typeof cards.get(code) !== 'object')
            cards.set(code, card);
        },
        onApproved: () => {
          changed();
          void before.then((request) => {
            const link = active.current;
            if (request && link?.code === code)
              setPage({
                kind: 'approved',
                request: { ...request, outcome: 'approved' },
                link,
              });
          });
        },
      });
      const answered = job.catch((): JoinResult => ({ outcome: 'failed' }));
      if (!followed.has(job)) {
        followed.add(job);
        void answered.then(async (asked) => {
          changed();
          const link = active.current;
          if (link?.code !== code || isBusy()) return;
          if (asked.outcome === 'joined') {
            close();
            navigateToGroup({ id: asked.groupId, archived: 0 });
          } else if (asked.outcome === 'already-a-member')
            setPage({ kind: 'notice', message: alreadyIn });
          else {
            const position = (await before)?.position;
            const [saved, ended] = await Promise.all([
              requestByCode(db, code),
              position === undefined ? undefined : endedRequestAt(db, position),
            ]).catch(() => []);
            if (active.current !== link) return;
            if (ended) setPage({ kind: 'ended', request: ended, link });
            else if (saved) setPage(pageFor(saved, link, asked, afterSend));
          }
        });
      }
      await answered;
    },
    [db, followed, cards, close, pageFor],
  );

  // The cards on Groups are read again also after what this screen has not started: a move
  // cancels requests, and a join can go on from before an import (GROUPS-108.2).
  useEffect(() => listenForDoorbell(db, changed), [db]);

  // A question the doorbell asks shows here as this screen's own do (SHARING-393.2).
  useEffect(() => askWith(db, (code) => askAbout(code)), [db, askAbout]);

  const showSendResult = useCallback(
    async (
      link: InviteCredentials,
      job: Promise<SendResult>,
      previous?: Page,
      stored?: JoinRequest,
    ) => {
      const next = await job;
      if (active.current !== link) return;
      if (next.kind === 'blocked') {
        Alert.alert(
          currentMessage('join.sendError'),
          currentMessage(next.message),
          [{ text: currentMessage('common.ok') }],
        );
        if (previous) setPage(previous);
        else await read(link);
      } else if (next.kind === 'refused')
        setPage({ kind: 'notice', message: next.message });
      // The question that follows shows what it finds.
      else if (next.kind === 'request')
        setPage({
          ...next,
          link,
          stored: next.request.sent ? undefined : stored,
        });
    },
    [read],
  );

  const showCancelResult = useCallback(
    async (link: InviteCredentials, job: Promise<CancelResult>) => {
      const result = await job;
      if (active.current !== link) return;
      if (result.kind === 'failed')
        Alert.alert(
          currentMessage('join.cancelError'),
          currentMessage(result.message),
          [{ text: currentMessage('common.ok') }],
        );
      else if (result.kind === 'cancelled') close();
    },
    [close],
  );

  const open = useCallback(
    // `shown` is the request as its card shows it, when the opening comes from the card.
    async (link: InviteCredentials | undefined, shown?: JoinRequest) => {
      const fromCard = shown !== undefined;
      if (!link) {
        active.current = undefined;
        setPage({ kind: 'notice', message: cannotUse });
        return;
      }
      if (
        active.current?.code === link.code &&
        active.current.secret === link.secret
      )
        return;
      active.current = link;
      // Capture a sending before the local reads in case its answer arrives during them. A
      // cancellation whose answer does leaves nothing to show: the request is gone by then.
      const {
        sending: put,
        cancelling: del,
        replacements,
      } = stateOf(db, link.code);
      // A card opens on its request at once, as the card shows it; what the local data
      // holds replaces it below.
      setPage((previous) =>
        shown && !put && !del
          ? pageFor(shown, link)
          : previous && { kind: 'loading' },
      );
      try {
        if (!fromCard) {
          const group = await groupForLink(db, link);
          if (active.current !== link) return;
          if (group) {
            close();
            navigateToGroup(group);
            return;
          }
        }
        const saved = await requestByCode(db, link.code);
        if (active.current !== link) return;
        const stored: Page | undefined = saved && {
          kind: 'request',
          request: saved,
          link,
        };
        // What is on its way for a request that went with the data it was in says nothing
        // of this link (SHARING-521.1).
        const gone = !saved && replacements !== localDataReplacements(db);
        if (put && !gone) {
          setPage({ kind: 'sending' });
          await showSendResult(link, put, stored);
        } else if (del && stored) {
          setPage(stored);
          await showCancelResult(link, del);
        } else if (saved) {
          setPage(pageFor(saved, link));
          void askAbout(link.code);
        } else if (fromCard) close();
        else await read(link);
      } catch {
        if (active.current === link)
          setPage({ kind: 'notice', message: wentWrong, retry: true, link });
      }
    },
    [db, close, read, pageFor, askAbout, showSendResult, showCancelResult],
  );

  useEffect(() => {
    const unsubscribe = onInviteLink((url) => void open(parseInviteLink(url)));
    return () => {
      active.current = undefined;
      unsubscribe();
    };
  }, [open]);

  usePushTaps(db, open, close);

  // When the app opens, which is when it starts and when it comes back from the
  // background, it asks about every request it holds that has not ended (SHARING-210.2).
  // Coming back to the loaded app after an import is no opening: an import connects to no
  // server (BACKUP-11.4), so what it brought is asked about at the next opening. After a
  // move it asks, but the push token waits for the next opening: the move has handed it
  // (SHARING-412.2, SHARING-413.3).
  useEffect(() => {
    const askAll = (opened = true) => {
      const requests = listJoinRequests(db);
      if (opened)
        // On resume the root may not have rendered the new settings yet.
        refreshPushToken(db, { requests, language: phoneSettings().language });
      void requests.then(
        (all) => {
          all.forEach((request) => {
            if (request.code !== null) void askAbout(request.code);
          });
        },
        () => undefined,
      );
    };
    if (startedOn !== 'import') askAll(startedOn === 'launch');
    let away = false;
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        askAll();
      }
    });
    return () => appState.remove();
  }, [db, askAbout, startedOn]);

  // A language chosen in Settings is reported at once, as at an opening (SHARING-436.1).
  useEffect(
    () =>
      onLanguageChosen(() => {
        const requests = listJoinRequests(db);
        // Without an API or the permission nothing awaits the read.
        requests.catch(() => undefined);
        refreshPushToken(db, { requests, language: phoneSettings().language });
      }),
    [db],
  );

  function send(
    from: FormPage | Extract<Page, { kind: 'request' }>,
    request: JoinRequest,
  ) {
    const { link } = from;
    const stored = from.kind === 'form' ? from.again : from.stored;
    const isNew = from.kind === 'form' && !stored;
    const { sending, cancelling, replacements } = stateOf(db, request.code);
    // A new request waits for nothing about one that went with the data it was in.
    const gone = isNew && replacements !== localDataReplacements(db);
    if (active.current !== link || (!gone && (sending || cancelling))) return;
    setPage(
      from.kind === 'form' ? { ...from, preparing: true } : { kind: 'sending' },
    );
    const job = sendJoinRequest(
      db,
      request,
      userId,
      isNew,
      changed,
      stored,
      // Renewal can remove other request cards even when this draft could not be sent.
    ).finally(changed);
    // The API will not take it from a member device: it may have been approved meanwhile.
    void job.then((result) => {
      if (result.kind === 'member') void askAbout(request.code, true);
      if (result.kind === 'request' && result.request.sent && !result.reason)
        offerNotifications(db);
    });
    void showSendResult(link, job, from, stored);
  }

  function askToCancel(link: InviteCredentials, request: JoinRequest) {
    if (active.current !== link || stateOf(db, request.code).cancelling) return;
    Alert.alert(
      currentMessage('join.cancelTitle'),
      currentMessage('join.cancelWarning'),
      [
        { text: currentMessage('join.keepWaiting'), style: 'cancel' },
        {
          text: currentMessage('join.cancel'),
          style: 'destructive',
          onPress: () => {
            const { sending, cancelling } = stateOf(db, request.code);
            if (active.current !== link || sending || cancelling) return;
            const job = cancelJoinRequest(db, request).finally(changed);
            void showCancelResult(link, job);
          },
        },
      ],
      { cancelable: true },
    );
  }

  return {
    page,
    close,
    askToCancel,
    cards: {
      revision,
      openRequest: (request: JoinRequest | EndedJoinRequest) => {
        if (request.code !== null) {
          void open({ code: request.code, secret: request.secret }, request);
          return;
        }
        // What is left of it has no link: its own object stands for this opening.
        const link = { code: '', secret: '' };
        active.current = link;
        setPage({ kind: 'ended', request, link });
      },
    },
    submit(
      form: FormPage,
      name: string,
      memberId: string | null,
      takeover: boolean,
    ) {
      if (form.again) {
        send(form, {
          ...form.again,
          name,
          memberId,
          takeover,
          sent: 0,
          outcome: null,
        });
        return;
      }
      const { copy, card, link } = form;
      const request: JoinRequest = {
        ...link,
        name,
        memberId,
        takeover,
        groupName: card.name,
        sent: 0,
        // The one group an approval of this request may replace.
        copyGroupId: copy?.groupId ?? null,
      };
      // Asked once, where something of the copy can be lost: always for the phone's own
      // copy, and for a read-only copy that has changes it never sent (SHARING-226.5).
      const ask = copy && (copy.own || copy.unsent > 0);
      if (!ask) {
        send(form, request);
        return;
      }
      function alertIfOpen(...args: Parameters<typeof Alert.alert>) {
        const [title, body, actions, options] = args;
        if (active.current === link)
          Alert.alert(
            title,
            body,
            actions ?? [{ text: currentMessage('common.ok') }],
            options,
          );
      }
      void renewBeforeCopyConfirmation(db).then(
        (renewed) => {
          if (renewed) changed();
          alertIfOpen(
            copy.own
              ? currentMessage('join.replaceYours')
              : currentMessage('join.replaceCopy'),
            copy.own
              ? currentMessage('join.replaceWarning', { name: card.name })
              : currentMessage('join.replaceUnsent', { count: copy.unsent }),
            [
              { text: currentMessage('common.cancel'), style: 'cancel' },
              {
                text: currentMessage('join.send'),
                onPress: () => send(form, request),
              },
            ],
            { cancelable: true },
          );
        },
        () =>
          alertIfOpen(
            currentMessage('join.sendError'),
            currentMessage(wentWrong),
          ),
      );
    },
    retry() {
      if (page?.kind === 'request') send(page, page.request);
      else if (page?.kind === 'approved' && active.current === page.link) {
        // Asks and joins again (SHARING-221.2).
        setPage({ ...page, reason: undefined });
        void askAbout(page.request.code);
      } else if (
        page?.kind === 'notice' &&
        page.link &&
        active.current === page.link
      ) {
        const link = { ...page.link };
        active.current = undefined;
        void open(link);
      }
    },
    /** Forgets a request that has ended, once the person has seen what became of it. */
    forget() {
      if (page?.kind !== 'ended' || active.current !== page.link) return;
      void forgetEndedRequest(db, page.request.position).then(
        () => {
          changed();
          close();
        },
        () => undefined,
      );
    },
  };
}
