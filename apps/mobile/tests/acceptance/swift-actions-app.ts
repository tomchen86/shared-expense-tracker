import * as fs from 'node:fs';
import * as path from 'node:path';

// The actions that the app offers Shortcuts, read from the Swift of its own modules: Jest runs
// no Swift, and an action's names are kept for good (LEDGER-685.1). This reads the Swift as
// text, without its comments, and says of each action what a shortcut or its user would notice.
// What could make an action without looking like one is told as an action too, so that a test
// that expects one finds two. tests/ledger/swift-actions.test.ts has the ways that it knows.

/** A Swift file. */
export interface Swift {
  path: string;
  source: string;
}

export interface OfferedAction {
  /** The name of its type, by which a shortcut knows it unless `otherwise` has another. */
  identifier: string;
  /** What the type conforms to. */
  conformsTo: string;
  /** The systems it is there on, as `@available` has them. */
  availability: string[];
  /** The conditions under which it is compiled, apart from those that hold on every iPhone. */
  conditions: string[];
  /** What Shortcuts shows for the action: a key of Localizable.strings. */
  title: string | undefined;
  /** Each parameter's type and title, by the name that a shortcut knows it by. */
  parameters: Record<string, { type: string; title: string | undefined }>;
  modes: string | undefined;
  /** What the action hands back. */
  result: string | undefined;
  /**
   * What the files say anywhere that gives an action another identifier, hides it, opens the
   * app, asks the user or needs the phone unlocked.
   */
  otherwise: string[];
}

// Reading Swift

interface Read {
  /** The source without comments, each string literal written as § and its number and §. */
  code: string;
  /** What the literals say. */
  literals: string[];
}

const ESCAPES: Record<string, string> = {
  '0': '\u0000',
  n: '\n',
  r: '\r',
  t: '\t',
};

/** The index behind the closing `)` or `}` that belongs to the opening one at `from`. */
function endOf(code: string, from: number): number {
  let depth = 0;
  for (let at = from; at < code.length; at += 1) {
    if ('({['.includes(code[at])) depth += 1;
    if (')}]'.includes(code[at])) depth -= 1;
    if (depth === 0) return at + 1;
  }
  throw new Error(`Nothing closes: ${code.slice(from, from + 40)}`);
}

export function readSwift(source: string): Read {
  const literals: string[] = [];
  let code = '';
  let at = 0;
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
    const opening = /(#*)("""|")/y;
    opening.lastIndex = at;
    const literal = opening.exec(source);
    if (!literal) {
      code += source[at];
      at += 1;
      continue;
    }
    const [all, hashes, quotes] = literal;
    at += all.length;
    let text = '';
    while (!source.startsWith(`${quotes}${hashes}`, at)) {
      if (at >= source.length) throw new Error('A literal has no end');
      if (!source.startsWith(`\\${hashes}`, at)) {
        text += source[at];
        at += 1;
        continue;
      }
      at += 1 + hashes.length;
      const escaped = source[at];
      if (escaped === '(') {
        // What is worked out as the app runs is no text that can be compared.
        at = endOf(source, at);
        text += '\u0000';
      } else if (escaped === 'u') {
        const [scalar, digits] = /^u\{([0-9a-f]+)\}/i.exec(
          source.slice(at, at + 12),
        )!;
        text += String.fromCodePoint(parseInt(digits, 16));
        at += scalar.length;
      } else {
        text += ESCAPES[escaped] ?? escaped;
        at += 1;
      }
    }
    at += quotes.length + hashes.length;
    code += `§${literals.push(text) - 1}§`;
  }
  return { code, literals };
}

// The actions

/** A type's name in Swift that ends as those that make an action do, `AppIntent` among them. */
const INTENT = /\b\w*Intent\b/;
const DECLARATION =
  /\b(struct|class|actor|enum|extension|protocol)\s+([\w.]+)[^:{}()=]*:\s*([^{}]+)\{/g;
/** What stands before a declaration and belongs to it. */
const ATTRIBUTES =
  /(?:@[\w.]+(?:\s*\((?:[^()]|\([^()]*\))*\))?\s*|\b(?:public|package|internal|private|fileprivate|final)\s+)*$/;
const HOLDS_ON_IPHONES = ['canImport(AppIntents)', 'os(iOS)'];
const OTHERWISE =
  /\b(?:persistentIdentifier|isDiscoverable|openAppWhenRun|continueInForeground|needsToContinueInForegroundError|requestValue|needsValueError|requestConfirmation|requestDisambiguation|requestChoice|authenticationPolicy)\b[^\n]*/g;
const HARMLESS = [
  /^openAppWhenRun(?::\s*Bool)?\s*(?:=\s*false|\{\s*(?:return\s+)?false\s*\})$/,
  /^isDiscoverable(?::\s*Bool)?\s*(?:=\s*true|\{\s*(?:return\s+)?true\s*\})$/,
  /^authenticationPolicy(?::\s*IntentAuthenticationPolicy)?\s*(?:=\s*|\{\s*(?:return\s+)?)(?:IntentAuthenticationPolicy)?\.alwaysAllowed\s*\}?$/,
];

const squeezed = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The conditions of the `#if`s that are open at the end of `code`. */
function openConditions(code: string): string[] {
  const open: string[] = [];
  for (const [, directive, condition] of code.matchAll(
    /^\s*#(if|elseif|else|endif)\b(.*)$/gm,
  )) {
    if (directive === 'if') open.push(squeezed(condition));
    else if (directive === 'endif') open.pop();
    else open.push(`${open.pop()}, #${directive}${condition}`);
  }
  return open;
}

/** The key that a title's Swift names, when it names one and nothing else. */
function keyIn(swift: string | undefined, literals: string[]) {
  const [, literal] =
    /^(?:(?:LocalizedStringResource|\.init)\(\s*)?§(\d+)§\s*\)?$/.exec(
      squeezed(swift ?? ''),
    ) ?? [];
  return literal === undefined ? swift : literals[Number(literal)];
}

/** What a static member of a type is set to. */
function staticMember(body: string, name: string): string | undefined {
  const found = new RegExp(
    `\\bstatic\\s+(?:let|var)\\s+${name}\\b\\s*(?::[^={\\n]+)?(?:=\\s*([^\\n]+)|\\{([^{}]*)\\})`,
  ).exec(body);
  const value = found?.[1] ?? found?.[2]?.replace(/^\s*return\b/, '');
  return value === undefined ? undefined : squeezed(value);
}

const DECLARES_EXTENSION = /\bextension\s+([\w.]+)[^{}]*\{/g;

/** What the `perform` in `body` hands back. */
function resultOfPerform(body: string): string | undefined {
  const [, result] =
    /\bfunc\s+perform\s*\(\s*\)[^{]*?->\s*([^{]+)\{/.exec(body) ?? [];
  return result && squeezed(result);
}

function parametersIn(body: string, literals: string[]) {
  const parameters: OfferedAction['parameters'] = {};
  for (const [, options, name, type] of body.matchAll(
    /@(?:AppIntents\.)?(?:Intent)?Parameter\b\s*(\((?:[^()]|\([^()]*\))*\))?\s*(?:(?:public|package|internal|private|fileprivate)\s+)*var\s+(\w+)\s*:\s*([^\n={]+)/g,
  )) {
    const title = /^\(\s*title:\s*([^,]+)\)$/.exec(
      squeezed(options ?? ''),
    )?.[1];
    parameters[name] = {
      type: squeezed(type).replace(/^Optional<(.+)>$/, '$1?'),
      // With anything beside a title, all of it: a default, a list to choose from.
      title: title === undefined ? options : keyIn(title, literals),
    };
  }
  return parameters;
}

/** Every action that these Swift files make, by the order of the files. */
export function actionsIn(files: readonly Swift[]): OfferedAction[] {
  const read = files.map(({ source }) => readSwift(source));
  const otherwise = read
    .flatMap(({ code }) => code.match(OTHERWISE) ?? [])
    .map(squeezed)
    .filter((line) => !HARMLESS.some((harmless) => harmless.test(line)));
  /** What `perform` hands back where the type's own body does not have it: in an extension. */
  const resultInAnExtension = (type: string) =>
    read
      .flatMap(({ code }) =>
        [...code.matchAll(DECLARES_EXTENSION)]
          .filter(([, name]) => name === type)
          .map(({ 0: all, index }) => {
            const start = index + all.length - 1;
            return resultOfPerform(code.slice(start, endOf(code, start)));
          }),
      )
      .find((result) => result !== undefined);
  return read.flatMap(({ code, literals }) => {
    const actions: OfferedAction[] = [];
    const strange = (identifier: string, conformsTo: string) =>
      actions.push({
        identifier,
        conformsTo,
        availability: [],
        conditions: [],
        title: undefined,
        parameters: {},
        modes: undefined,
        result: undefined,
        otherwise,
      });
    // The name and what it stands for, which can begin on the next line.
    for (const [all] of code.matchAll(
      /\btypealias\s+[^=]+=\s*[\w.]+(?:[ \t]+[\w.]+)*(?:\s*&\s*[\w.]+)*/g,
    ))
      if (INTENT.test(all)) strange(squeezed(all), 'a typealias');
    for (const [all] of code.matchAll(/@(?:AppIntents\.)?\w*Intent\b/g))
      strange(all, 'a macro');
    for (const found of code.matchAll(DECLARATION)) {
      const [all, kind, name, clause] = found;
      if (!INTENT.test(clause)) continue;
      const before = code.slice(0, found.index);
      const attributes = ATTRIBUTES.exec(before)![0];
      const start = found.index + all.length - 1;
      const body = code.slice(start, endOf(code, start));
      const depth =
        (before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);
      actions.push({
        identifier: `${kind === 'struct' ? '' : `${kind} `}${depth === 0 ? '' : 'inner '}${name}`,
        conformsTo: squeezed(clause).replace(/^AppIntents\./, ''),
        availability: [
          ...attributes.matchAll(/@available\s*\(([^()]*)\)/g),
        ].map(([, systems]) =>
          squeezed(systems).replace(/^iOS 27(?:\.0)?\s*,\s*\*$/, 'iOS 27.0, *'),
        ),
        conditions: [
          ...openConditions(before),
          ...[...body.matchAll(/^\s*#if\b(.*)$/gm)].map(([line]) =>
            squeezed(line),
          ),
        ].filter((condition) => !HOLDS_ON_IPHONES.includes(condition)),
        title: keyIn(staticMember(body, 'title'), literals),
        parameters: parametersIn(body, literals),
        modes: staticMember(body, 'supportedModes')?.replace(
          /^(?:IntentModes)?\.background$|^\[\s*\.background\s*\]$/,
          '.background',
        ),
        result: resultOfPerform(body) ?? resultInAnExtension(name),
        otherwise,
      });
    }
    return actions;
  });
}

// The app's own modules

const MOBILE = path.join(__dirname, '..', '..');
const MODULES = path.join(MOBILE, 'modules');

/** Every Swift file of the app's own modules, wherever it lies in them. */
export const swiftOfModules = (): Swift[] =>
  fs
    .readdirSync(MODULES, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.swift'))
    .sort()
    .map((file) => ({
      path: file,
      source: fs.readFileSync(path.join(MODULES, file), 'utf8'),
    }));

/** The Swift files of the module that makes the action, and what its own files say of the module. */
export function moduleOfTheAction() {
  const all = swiftOfModules();
  const found = all.find((file) => actionsIn([file]).length > 0);
  if (!found) return undefined;
  const [name] = found.path.split(path.sep);
  const directory = path.join(MODULES, name);
  const files = fs.readdirSync(directory, {
    recursive: true,
    encoding: 'utf8',
  });
  const config = files.find(
    (file) => path.basename(file) === 'expo-module.config.json',
  );
  return {
    swift: all
      .filter((file) => file.path.startsWith(`${name}${path.sep}`))
      .map(({ source }) => readSwift(source)),
    /** What Expo builds into the app: null when nothing. */
    config:
      config === undefined
        ? null
        : (JSON.parse(
            fs.readFileSync(path.join(directory, config), 'utf8'),
          ) as {
            platforms?: string[];
            apple?: { modules?: string[] };
            ios?: { modules?: string[] };
          }),
    hasPodspec: files.some((file) => file.endsWith('.podspec')),
  };
}

/** What Localizable.strings says for `key` in the app's language `language`, else the key itself. */
export function localized(language: string, key: string): string {
  const { expo } = JSON.parse(
    fs.readFileSync(path.join(MOBILE, 'app.json'), 'utf8'),
  ) as { expo: { locales: Record<string, string> } };
  const strings = JSON.parse(
    fs.readFileSync(path.join(MOBILE, expo.locales[language]), 'utf8'),
  ) as { ios?: { 'Localizable.strings'?: Record<string, string> } };
  return strings.ios?.['Localizable.strings']?.[key] ?? key;
}
