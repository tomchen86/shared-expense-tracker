import {
  classesIn,
  listenersIn,
  readKotlin,
  seenBy,
} from '../acceptance/kotlin-listener-app';

// The reader behind the test of the listener that Android hands the notifications. Nothing runs
// the Kotlin before a merge, so the ways in which a right version can be written are tried here,
// and what must not get past the reader.

// `#{` stands for the opening of a template, which JavaScript would take for its own.
const TRICKY = String.raw`
package expo.modules.example // "no literal"

/* "nor here" /* nor "here" */ "nor here" */
class Listener : NotificationListenerService() {
  val sign = '"'
  val quote = "say \"hi\"\n\u00e9 \$4"
  val pattern = """[$\u20A0-\u20CF]#{'$'}{2}"[^"]""""
  val other = $$"""$a$$#{'$'}"""
  fun name(id: Int) = "$id.#{if (id > 0) "}" else "none"}.json" // }
}
class Page(private val name: String) : expo.modules.kotlin.modules.Module() {}
class Plain
`.replaceAll('#{', '${');

test('reads what the literals say, and nothing of a comment', () => {
  const { code, literals } = readKotlin(TRICKY);

  expect(literals).toEqual(
    expect.arrayContaining([
      '"',
      'say "hi"\n\u00e9 $4',
      '[$\\u20A0-\\u20CF]${2}"[^"]"',
      '$a$$',
      '\u0000.\u0000.json',
    ]),
  );
  expect(literals.join()).not.toContain('here');
  expect(code).not.toMatch(/literal|here/);
});

test('names the classes with their package', () => {
  expect(classesIn(readKotlin(TRICKY))).toEqual([
    {
      name: 'expo.modules.example.Listener',
      parent: 'NotificationListenerService',
    },
    { name: 'expo.modules.example.Page', parent: 'Module' },
    { name: 'expo.modules.example.Plain', parent: undefined },
  ]);
});

const service = (inside: string, attributes = '') => `
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <!-- <service android:name=".Old"><action android:name="x" /></service> -->
  <queries>
    <package android:name="com.example.bank" />
    <!-- <package android:name="com.example.gone" /> -->
    <package android:name='com.example.pay'/>
  </queries>
  <application>
    <service android:name=".Listener" ${attributes}
      android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
      <intent-filter>
        <action android:name="android.service.notification.NotificationListenerService" />
      </intent-filter>
      ${inside}
    </service>
    <service android:name=".Other"><intent-filter /></service>
  </application>
</manifest>`;
const kinds = (which: string, value: string) =>
  `<meta-data android:name="android.service.notification.${which}_filter_types" android:value="${value}" />`;

test('says of a listener what Android knows it by', () => {
  expect(
    listenersIn(
      service(
        kinds('disabled', 'ongoing|conversations'),
        'android:exported="false"',
      ),
      'expo.modules.example',
    ),
  ).toEqual([
    {
      name: 'expo.modules.example.Listener',
      permission: 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      saysWhetherExported: true,
      kinds: ['alerting', 'silent'],
      declined: ['conversations', 'ongoing'],
    },
  ]);
  expect(
    listenersIn(service(kinds('default', 'alerting')), 'a')[0],
  ).toMatchObject({
    saysWhetherExported: false,
    kinds: ['alerting'],
    declined: [],
  });
});

test('says which apps a manifest asks to see', () => {
  expect(seenBy(service(''))).toEqual(['com.example.bank', 'com.example.pay']);
});
