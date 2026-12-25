import * as fs from 'node:fs';
import * as path from 'node:path';

// The listener that Android hands the notifications (LEDGER-750.1), read from the Kotlin and the
// manifests of the app's own modules: Jest runs no Kotlin, and nothing else does before a merge.
// This reads the files as text and says only what TypeScript, Android or a later version of the
// app knows the listener by, wherever in the module it stands. How the Kotlin does what it does is
// checked by hand. tests/ledger/kotlin-listener.test.ts has the ways of writing that it knows.

const MODULES = path.join(__dirname, '..', '..', 'modules');

// Reading Kotlin

export interface Kotlin {
  /** The source without comments, each literal written as § and its number and §. */
  code: string;
  /** What the literals say, with U+0000 for what is worked out as the app runs. */
  literals: string[];
}

const ESCAPES: Record<string, string> = {
  b: '\b',
  n: '\n',
  r: '\r',
  t: '\t',
};

export function readKotlin(source: string): Kotlin {
  const literals: string[] = [];
  let code = '';
  let at = 0;

  /** What an escape says; `at` is on its backslash, and then behind it. */
  function escaped() {
    const unicode = /\\u([0-9a-f]{4})/iy;
    unicode.lastIndex = at;
    const digits = unicode.exec(source)?.[1];
    at += digits ? 6 : 2;
    return digits
      ? String.fromCharCode(parseInt(digits, 16))
      : (ESCAPES[source[at - 1]] ?? source[at - 1]);
  }

  /** The text of the literal that `opening` opens and `closing` closes; `at` is behind it then. */
  function literal(opening: string, closing: string) {
    at += opening.length;
    const raw = closing === '"""';
    // `$$"""` needs two signs for what a single one does elsewhere.
    const sign = '$'.repeat(Math.max(1, opening.indexOf('"')));
    let text = '';
    while (!source.startsWith(closing, at)) {
      if (at >= source.length) throw new Error('A literal has no end');
      const template = closing !== "'" && source.startsWith(sign, at);
      const behind = source.slice(at + sign.length, at + sign.length + 6);
      if (!raw && source[at] === '\\') {
        text += escaped();
      } else if (template && /^\{'\$'\}/.test(behind)) {
        // The only way to write the sign itself where it could start a template.
        text += '$';
        at += sign.length + 5;
      } else if (template && /^\w/.test(behind) && !/^\d/.test(behind)) {
        text += '\u0000';
        at += sign.length;
        while (/\w/.test(source[at] ?? '')) at += 1;
      } else if (template && behind.startsWith('{')) {
        text += '\u0000';
        at += sign.length;
        let depth = 0;
        do {
          if (at >= source.length) throw new Error('A template has no end');
          const inner = opens();
          if (inner) literals.push(literal(...inner));
          else {
            depth += source[at] === '{' ? 1 : source[at] === '}' ? -1 : 0;
            at += 1;
          }
        } while (depth > 0);
      } else {
        text += source[at];
        at += 1;
      }
    }
    // A raw text can end with quotation marks of its own.
    while (raw && source[at + 3] === '"') {
      text += '"';
      at += 1;
    }
    at += closing.length;
    return text;
  }

  /** How the literal that starts at `at` opens and closes, when one does. */
  function opens(): [string, string] | undefined {
    const start = /(\$*)("""|")|'/y;
    start.lastIndex = at;
    const found = start.exec(source);
    return found ? [found[0], found[2] ?? "'"] : undefined;
  }

  while (at < source.length) {
    if (source.startsWith('//', at)) {
      const end = source.indexOf('\n', at);
      at = end < 0 ? source.length : end;
      continue;
    }
    if (source.startsWith('/*', at)) {
      let depth = 0;
      do {
        if (at >= source.length) throw new Error('A comment has no end');
        const mark = source.slice(at, at + 2);
        depth += mark === '/*' ? 1 : mark === '*/' ? -1 : 0;
        at += mark === '/*' || mark === '*/' ? 2 : 1;
      } while (depth > 0);
      code += ' ';
      continue;
    }
    const start = opens();
    if (start) {
      const text = literal(...start);
      code += `§${literals.push(text) - 1}§`;
      continue;
    }
    code += source[at];
    at += 1;
  }
  return { code, literals };
}

/** The classes that a Kotlin file declares, with its package, and what each is made of. */
export const classesIn = ({ code }: Kotlin) => {
  const [, home] = /^\s*package\s+([\w.]+)/m.exec(code) ?? [];
  return [
    ...code.matchAll(/\bclass\s+(\w+)\s*(?:\([^()]*\)\s*)?(?::\s*([\w.]+))?/g),
  ].map(([, name, parent]) => ({
    name: home ? `${home}.${name}` : name,
    parent: parent?.replace(/^.*\./, ''),
  }));
};

// Reading a manifest

/** Every element `name` of `xml`, with its attributes without their prefix, and what is in it. */
function elements(xml: string, name: string) {
  const found = new RegExp(
    `<${name}((?:\\s+[\\w:.-]+\\s*=\\s*(?:"[^"]*"|'[^']*'))*)\\s*(?:/>|>([^]*?)</${name}\\s*>)`,
    'g',
  );
  return [...xml.replace(/<!--[^]*?-->/g, '').matchAll(found)].map(
    ([, attributes, inside]) => ({
      attributes: Object.fromEntries(
        [
          ...attributes.matchAll(
            /(?:[\w.-]+:)?([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
          ),
        ].map(([, key, double, single]) => [key, double ?? single]),
      ) as Record<string, string | undefined>,
      inside: inside ?? '',
    }),
  );
}

const LISTENS = 'android.service.notification.NotificationListenerService';
/** The kinds of notifications that Android 12 and later tell apart. */
const KINDS = ['alerting', 'conversations', 'ongoing', 'silent'];

/** The notification listeners that `manifest` offers Android, in a package called `home`. */
export const listenersIn = (manifest: string, home: string) =>
  elements(manifest, 'service')
    .filter(({ inside }) =>
      elements(inside, 'action').some(
        ({ attributes }) => attributes.name === LISTENS,
      ),
    )
    .map(({ attributes, inside }) => {
      const kinds = (which: string, otherwise: string[]) =>
        elements(inside, 'meta-data')
          .find(
            ({ attributes: { name } }) =>
              name === `android.service.notification.${which}_filter_types`,
          )
          ?.attributes.value?.split('|')
          .map((kind) => kind.trim()) ?? otherwise;
      const declined = kinds('disabled', []);
      return {
        name: attributes.name?.replace(/^\./, `${home}.`),
        permission: attributes.permission,
        // Android 12 and later installs no app that leaves it open.
        saysWhetherExported: attributes.exported !== undefined,
        // Those that it asks for from the start, as long as the user leaves them on.
        kinds: kinds('default', KINDS)
          .filter((kind) => !declined.includes(kind))
          .sort(),
        declined: declined.sort(),
      };
    });

/** The packages that `manifest` asks Android to let the app see. */
export const seenBy = (manifest: string) =>
  elements(manifest, 'queries').flatMap(({ inside }) =>
    elements(inside, 'package').map(({ attributes }) => attributes.name ?? ''),
  );

// The app's own modules

interface Config {
  platforms?: string[];
  android?: { modules?: string[] };
}

/** What each of the app's own modules has for Android. */
const modules = () =>
  fs.readdirSync(MODULES).map((name) => {
    const directory = path.join(MODULES, name);
    const files = fs
      .readdirSync(directory, { recursive: true, encoding: 'utf8' })
      .filter((file) => !/(^|\/)(node_modules|build)\//.test(file))
      .sort();
    const read = (matches: RegExp) =>
      files
        .filter((file) => matches.test(file))
        .map((file) => fs.readFileSync(path.join(directory, file), 'utf8'));
    const [config] = read(/(^|\/)expo-module\.config\.json$/);
    const [, home] =
      /\bnamespace\s*=?\s*["']([\w.]+)["']/.exec(
        read(/(^|\/)build\.gradle(\.kts)?$/).join('\n'),
      ) ?? [];
    const manifests = read(/(^|\/)src\/main\/AndroidManifest\.xml$/);
    return {
      name,
      config: config === undefined ? null : (JSON.parse(config) as Config),
      kotlin: read(/\.kt$/).map(readKotlin),
      listeners: manifests.flatMap((each) => listenersIn(each, home ?? '')),
      sees: manifests.flatMap(seenBy),
    };
  });

/** Every notification listener that the app's own modules offer Android. */
export const offeredListeners = () =>
  modules().flatMap(({ listeners }) => listeners);

/** Every package that the app's own modules ask Android to let the app see. */
export const seenApps = () => modules().flatMap(({ sees }) => sees);

/** The module that has the listener, for the names and texts in its Kotlin. */
export function moduleOfTheListener() {
  const found = modules().find(({ listeners }) => listeners.length > 0);
  return {
    config: found?.config ?? null,
    classes: found?.kotlin.flatMap(classesIn) ?? [],
    code: found?.kotlin.map(({ code }) => code).join('\n') ?? '',
    literals: found?.kotlin.flatMap(({ literals }) => literals) ?? [],
  };
}

/** The list of the apps that are read (LEDGER-751.1), as a resource that Kotlin reads by its name. */
export const LIST = 'listed_apps';

/** The packages on the list, in its order. */
export const listedApps = () =>
  fs
    .readFileSync(
      path.join(
        MODULES,
        `payment-notifications/android/src/main/res/raw/${LIST}.txt`,
      ),
      'utf8',
    )
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'));
