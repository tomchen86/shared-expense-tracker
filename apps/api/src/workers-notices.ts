import type { OwnerNotices } from './sync/database-usage';

// How the Worker next to the database tells the owner that the database's usage passed a
// threshold (SYNC-466.1, ADR-0065): an issue in the repository through GitHub's REST API,
// and an email through Cloudflare's Email Sending where the environment has all it needs.

/** The bindings and secrets in wrangler.database.jsonc that telling the owner reads. */
export interface NoticeBindings {
  /**
   * `repository` (`<owner>/<name>`) is where the issue is opened and `assignee` whom it
   * is assigned to; `emailFrom` is the sender of the email, on a domain onboarded to
   * Email Sending.
   */
  OWNER_NOTICES?: {
    repository?: string;
    assignee?: string;
    emailFrom?: string;
  };
  /**
   * A secret of the Worker: a token of the bot account that can write this repository's
   * issues, so that the issue notifies the owner it is assigned to.
   */
  GITHUB_ISSUES_TOKEN?: string;
  /** A secret of the Worker: the owner's address, which stays out of the repository. */
  OWNER_EMAIL_ADDRESS?: string;
  /** The `send_email` binding. */
  OWNER_EMAIL?: {
    send(message: {
      from: string;
      to: string;
      subject: string;
      text: string;
    }): Promise<unknown>;
  };
}

/** GitHub refuses a request without one. It names the API, not a person. */
const USER_AGENT = 'shared-expense-tracker-api';

/** How long GitHub has to answer before the try counts as failed. */
const GITHUB_TIMEOUT_MS = 30_000;

/**
 * The ways this Worker tells the owner. Opening the issue fails without the token or the
 * repository, and on any answer of GitHub's but 201. The email is a way only where the
 * Worker has the binding, the sender and the address: without one of them none is sent,
 * and that is no failure.
 */
export function ownerNoticesOf(env: NoticeBindings): OwnerNotices {
  const { repository, assignee, emailFrom } = env.OWNER_NOTICES ?? {};
  const token = env.GITHUB_ISSUES_TOKEN;
  const mailer = env.OWNER_EMAIL;
  const to = env.OWNER_EMAIL_ADDRESS;
  return {
    async openIssue({ title, body }) {
      if (!token || !repository || !assignee) {
        throw new Error(
          'No issue was opened: the Worker lacks GITHUB_ISSUES_TOKEN, or the repository or assignee of OWNER_NOTICES',
        );
      }
      const response = await fetch(
        `https://api.github.com/repos/${repository}/issues`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'User-Agent': USER_AGENT,
            'X-GitHub-Api-Version': '2022-11-28',
          },
          body: JSON.stringify({ title, body, assignees: [assignee] }),
          signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
        },
      );
      // The answer's body is not read: it may quote the request.
      await response.body?.cancel();
      if (response.status !== 201) {
        throw new Error(
          `No issue was opened: GitHub answered ${response.status}`,
        );
      }
    },
    ...(mailer && emailFrom && to
      ? {
          async sendEmail({ subject, text }) {
            await mailer.send({ from: emailFrom, to, subject, text });
          },
        }
      : {}),
  };
}
