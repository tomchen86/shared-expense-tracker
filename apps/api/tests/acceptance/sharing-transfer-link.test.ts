import {
  ANDROID_DOWNLOAD,
  CODE,
  EVERYTHING,
  IOS_DOWNLOAD,
  NO_DATABASE,
  ORIGIN,
  contentType,
  downloadPage,
  linkTo,
  pageLinks,
  pageTexts,
  show,
  useLinksApi,
} from './sharing-links-app';

// The path of a transfer link answers with the download page, worded for someone who
// scanned the code on an old phone (ADR-0048). No request here is signed or names a
// device: anyone may ask for it.

const api = useLinksApi();

const APP_NAME = 'Shared Expense Tracker';
const INVITED = "You've been invited to join a group.";
const MOVE = 'Move your data to this phone.';
const OPEN = 'Open in App';
const INSTALL =
  "Don't have the app? Install it, then scan the code on your old phone again.";
const NOT_AVAILABLE = "Don't have the app? It isn't available to download yet.";
const FOR_IPHONE = 'Download for iPhone';
const FOR_ANDROID = 'Download for Android';

const TRANSFER = '/t';
const TRANSFER_CODE = '0123456789ABCDEFGHJKMNPQRSTV';
const WHOLE_LINK = `${ORIGIN}${TRANSFER}#${TRANSFER_CODE}`;

describe('SHARING-338.1', () => {
  test('[SHARING-338.1] answers the path of a transfer link with the download page as HTML, with no redirect and no cookie, under the policy of the invite page', async () => {
    const server = await api.start(EVERYTHING);

    const response = await server.fetch(TRANSFER);

    expect(response.status).toBe(200);
    expect(contentType(response)).toBe('text/html;charset=utf-8');
    expect(response.headers.get('set-cookie')).toBeNull();
    const policy = response.headers.get('content-security-policy');
    expect(policy).not.toBeNull();
    expect(policy).toBe((await downloadPage(server, `/i/${CODE}`)).policy);
  });

  test('[SHARING-338.1] shows the name, what the link is for, Open in App, how to install and both download links, top to bottom, and nothing of an invitation', async () => {
    const { html } = await downloadPage(await api.start(EVERYTHING), TRANSFER);
    const { document } = await show(html, WHOLE_LINK);

    expect(pageTexts(document)).toEqual([
      APP_NAME,
      MOVE,
      OPEN,
      INSTALL,
      FOR_IPHONE,
      FOR_ANDROID,
    ]);
    expect(pageTexts(document)).not.toContain(INVITED);
    expect(document.title).toBe(APP_NAME);
    expect(pageLinks(document)).toEqual([
      [OPEN, expect.any(String)],
      [FOR_IPHONE, IOS_DOWNLOAD],
      [FOR_ANDROID, ANDROID_DOWNLOAD],
    ]);
  });

  test('[SHARING-338.1] says the app cannot be downloaded yet when the environment has no download link', async () => {
    const { status, html } = await downloadPage(await api.start({}), TRANSFER);
    const { document } = await show(html, WHOLE_LINK);

    expect(status).toBe(200);
    expect(pageTexts(document)).toEqual([APP_NAME, MOVE, OPEN, NOT_AVAILABLE]);
  });

  test('[SHARING-338.1] leads Open in App to the transfer link on the app scheme, with what follows the #', async () => {
    const { html } = await downloadPage(await api.start(EVERYTHING), TRANSFER);

    const { document } = await show(html, WHOLE_LINK);

    expect(linkTo(document, OPEN)).toBe(
      `shared-expense-tracker://t#${TRANSFER_CODE}`,
    );
  });

  test('[SHARING-338.1] answers the same page and policy whatever query and cookie the request carries, and sets no cookie', async () => {
    const server = await api.start(EVERYTHING);
    const first = await downloadPage(server, TRANSFER);
    expect(first.status).toBe(200);
    expect(first.html).toContain(MOVE);

    const withQuery = await downloadPage(server, `${TRANSFER}?x=1`);
    const withCookie = await server.fetch(TRANSFER, {
      headers: { Cookie: 'a=b' },
    });

    expect(withQuery).toEqual(first);
    expect(withCookie.status).toBe(200);
    expect(withCookie.headers.get('set-cookie')).toBeNull();
    expect(withCookie.headers.get('content-security-policy')).toBe(
      first.policy,
    );
    expect(await withCookie.text()).toBe(first.html);
  });

  test('[SHARING-338.1] answers no download page for a longer path or another method, while GET /t is answered', async () => {
    const server = await api.start(EVERYTHING);
    expect((await server.fetch(TRANSFER)).status).toBe(200);

    for (const [path, init] of [
      ['/t/', {}],
      ['/t/abc', {}],
      [TRANSFER, { method: 'POST' }],
    ] as const) {
      const response = await server.fetch(path, init);

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(response.status).toBeLessThan(500);
      expect(await response.text()).not.toContain(MOVE);
    }
  });

  test('[SHARING-338.1] answers HEAD /t as it answers GET, with no content', async () => {
    const server = await api.start(EVERYTHING);
    const get = await server.fetch(TRANSFER);
    expect(get.status).toBe(200);

    const head = await server.fetch(TRANSFER, { method: 'HEAD' });

    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe(
      get.headers.get('content-type'),
    );
    expect(head.headers.get('content-security-policy')).toBe(
      get.headers.get('content-security-policy'),
    );
    expect(await head.text()).toBe('');
  });

  test('[SHARING-338.1] answers the page without its database as it does with it', async () => {
    const expected = await (await api.start(EVERYTHING)).fetch(TRANSFER);
    const response = await (
      await api.start(EVERYTHING, NO_DATABASE)
    ).fetch(TRANSFER);

    expect(expected.status).toBe(200);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(
      expected.headers.get('content-type'),
    );
    expect(await response.text()).toBe(await expected.text());
  });
});
