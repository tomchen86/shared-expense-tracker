import { actionsIn } from '../acceptance/swift-actions-app';

// The reader behind the test of the action that the app offers Shortcuts. Nothing runs the
// Swift before a merge, and an action that got another name breaks the shortcuts of users
// without an error, so what must not get past the reader is tried here.

const SWIFT = `import AppIntents

/// Records what a notification says.
@available(iOS 27.0, *)
struct RecordIntent: AppIntent {
  static let title: LocalizedStringResource = "Record"
  static let supportedModes: IntentModes = .background

  @Parameter(title: "Body")
  var body: String?

  func perform() async throws -> some IntentResult {
    try write(body ?? "}") // The brace in the text closes nothing.
    return .result()
  }
}
`;

const read = (...sources: string[]) =>
  actionsIn(sources.map((source, at) => ({ path: `${at}.swift`, source })));

function changed(from: string, to: string) {
  expect(SWIFT).toContain(from);
  return SWIFT.replace(from, to);
}

const inTheType = (line: string) => changed('  func', `  ${line}\n\n  func`);
const inAnExtension = (line: string) =>
  `extension RecordIntent {\n  ${line}\n}\n`;
const another = (from = '', to = '') =>
  SWIFT.replaceAll('RecordIntent', 'OtherIntent').replace(from, to);

const ACTION = {
  identifier: 'RecordIntent',
  conformsTo: 'AppIntent',
  availability: ['iOS 27.0, *'],
  conditions: [],
  title: 'Record',
  parameters: { body: { type: 'String?', title: 'Body' } },
  modes: '.background',
  result: 'some IntentResult',
  otherwise: [],
};

test.each([
  ['as it is', () => [SWIFT]],
  ['beside other Swift', () => ['struct Page: View {}\n', SWIFT]],
  [
    'with its members spelled in other ways',
    () => [
      changed(
        ': LocalizedStringResource = "Record"',
        ': LocalizedStringResource { "Record" }',
      )
        .replace('let supportedModes', 'let\n    supportedModes')
        .replace('"Body")\n ', 'LocalizedStringResource("Body"))')
        .replace('String?', 'Optional<String>'),
    ],
  ],
  [
    'with its module’s name before what is its module’s',
    () => [
      changed(': AppIntent', ': AppIntents.AppIntent').replace(
        '@Parameter',
        '@AppIntents.Parameter',
      ),
    ],
  ],
  [
    'behind another type that performs something',
    () => [`struct Work {\n  func perform() -> Bool { true }\n}\n\n${SWIFT}`],
  ],
  [
    'that performs in an extension',
    () => [
      'struct Work {\n  func perform() -> Bool { true }\n}\n',
      changed(
        '  func perform',
        '}\n\nextension RecordIntent {\n  func perform',
      ),
    ],
  ],
  [
    'with what would hold without it',
    () => [
      `#if canImport(AppIntents)\n${inTheType('static let openAppWhenRun = false')}#endif\n`,
    ],
  ],
])('reads the action %s', (_, sources) => {
  expect(read(...sources())).toEqual([ACTION]);
});

test.each([
  ['a line comment', SWIFT.replace(/^/gm, '// ')],
  ['a comment around another', `/* /* */\n${SWIFT}*/\n`],
  ['a text', `let old = #"""\n${SWIFT}"""#\n`],
])('finds no action in %s', (_, source) => {
  expect(read(source)).toEqual([]);
});

test.each([
  ['in the same file', () => [SWIFT + another()]],
  ['in another file', () => [SWIFT, another()]],
  ['of another kind', () => [SWIFT, another('AppIntent {', 'OpenIntent {')]],
  [
    'that conforms in an extension',
    () => [SWIFT, another(': AppIntent', ''), 'extension Other: AppIntent {}'],
  ],
  [
    'by a protocol of its own',
    () => [SWIFT, 'protocol Action: AppIntent {}', another('AppI', 'I')],
  ],
  ['by a typealias', () => [SWIFT, 'typealias Action = AppIntent\n']],
  [
    'by a typealias on two lines',
    () => [SWIFT, 'typealias Action =\n  Sendable &\n  AppIntent\n'],
  ],
  ['by a macro', () => [SWIFT, '@AppIntent(schema: .mail.send)\nstruct A {}']],
  [
    'by a macro with its module’s name',
    () => [SWIFT, '@AppIntents.AppIntent(schema: .mail.send)\nstruct A {}'],
  ],
])('finds a second action %s', (_, sources) => {
  expect(read(...sources()).length).toBeGreaterThan(1);
});

test.each([
  ['its name', () => [changed('RecordIntent', 'KeepIntent')]],
  [
    'its identifier',
    () => [SWIFT, inAnExtension('static let persistentIdentifier = "Keep"')],
  ],
  ['a parameter’s name', () => [changed('var body', 'var text')]],
  ['a parameter’s type', () => [changed('String?', 'String')]],
  ['a parameter’s default', () => [changed('"Body")', '"Body", default: "")')]],
  ['the systems it is on', () => [changed('iOS 27.0', 'iOS 26.0')]],
  ['the builds it is in', () => [`#if DEBUG\n${SWIFT}#endif\n`]],
  [
    'whether it opens the app',
    () => [changed('= .background', '= [.background, .foreground]')],
  ],
  [
    'whether it opens the app, from another file',
    () => [SWIFT, inAnExtension('static let openAppWhenRun = true')],
  ],
  [
    'whether Shortcuts lists it',
    () => [inTheType('static let isDiscoverable = false')],
  ],
  [
    'whether the phone must be unlocked',
    () => [
      inTheType(
        'static let authenticationPolicy = IntentAuthenticationPolicy.requiresAuthentication',
      ),
    ],
  ],
  [
    'whether it asks',
    () => [changed('try write', 'try await requestConfirmation(); try write')],
  ],
  [
    'what it hands back',
    () => [changed('IntentResult', 'IntentResult & ReturnsValue<Bool>')],
  ],
  [
    'what it hands back, behind another type that performs something',
    () => [
      `struct Work {\n  func perform() -> some IntentResult { true }\n}\n${changed('IntentResult', 'IntentResult & ReturnsValue<Bool>')}`,
    ],
  ],
  [
    'a parameter’s type, with its module’s name before it',
    () => [
      changed('@Parameter', '@AppIntents.Parameter').replace(
        'String?',
        'String',
      ),
    ],
  ],
  ['its title', () => [changed('"Record"', '"Keep"')]],
])('sees another value for %s', (_, sources) => {
  const actions = read(...sources());

  expect(actions).toHaveLength(1);
  expect(actions[0]).not.toEqual(ACTION);
});
