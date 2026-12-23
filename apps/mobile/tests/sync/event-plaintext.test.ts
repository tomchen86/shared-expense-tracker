import { firstUploadOf } from '../../src/sync/loop';
import { eventPlaintext } from '../../src/sync/transport';

const sent = (content: string) =>
  Buffer.from(eventPlaintext(content)).toString('utf8');

test('sends content the phone wrote as it is stored', () => {
  const content = JSON.stringify({
    id: 'e1',
    stamp: { ms: 1_000, counter: 0, device: 'phone-a' },
    units: { title: { value: 'Caf\u00e9 \u2708\uFE0F' } },
  });
  expect(sent(content)).toBe(content);
});

test('sends a key written twice once, with the last value written', () => {
  expect(sent('{"id":"e1","type":"expense","id":"e2"}')).toBe(
    '{"id":"e2","type":"expense"}',
  );
});

test('sends content written over several lines with no spaces', () => {
  expect(sent(' {\n  "id": "e1",\r\n\t"units": {}\n}\n')).toBe(
    '{"id":"e1","units":{}}',
  );
});

test('sends content that is no JSON as it is stored', () => {
  expect(sent('{id:"e1"}')).toBe('{id:"e1"}');
});

// One upload's body holds 1,048,576 bytes, and each byte of a plaintext takes two of them.
const row = (id: string, content: string) => ({ id, content });
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

test('an upload counts an event at the length it is sent with, not the stored one', () => {
  // 1e20 is stored in 4 bytes and sent in 21.
  const content = `{"id":"e1","big":[${Array(15_000).fill('1e20').join(',')}]}`;
  expect(content.length).toBeLessThan(80_000);
  expect(eventPlaintext(content).length).toBeGreaterThan(300_000);
  const rows = [row('a', content), row('b', content), row('c', content)];
  expect(ids(firstUploadOf(rows, 1))).toEqual(['a']);
});

test('an upload counts an event stored over many lines at the shorter length it is sent with', () => {
  const content = `{"id":"e1"${' '.repeat(400_000)}}`;
  const rows = [row('a', content), row('b', content), row('c', content)];
  expect(ids(firstUploadOf(rows, 1))).toEqual(['a', 'b', 'c']);
});

test('an event that is no JSON does not stop the events of its upload', () => {
  const rows = [
    row('a', '{"id":"e1"}'),
    row('b', '{id:"e2"}'),
    row('c', '{"id":"e3"}'),
  ];
  expect(ids(firstUploadOf(rows, 1))).toEqual(['a', 'b', 'c']);
});

test('an upload counts what it says its events add, and not what the events it leaves out add', () => {
  const empty = JSON.stringify({
    epoch: 1,
    events: [row('a', ''), row('b', '')],
  }).length;
  // Two events that fill a body which says nothing, to its last byte or the one before.
  const plaintext = Math.floor((1_048_576 - empty) / 4) - 41;
  const content = JSON.stringify({ id: 'a'.repeat(plaintext - 9) });
  expect(eventPlaintext(content)).toHaveLength(plaintext);
  const expense = { ...row('b', content), adds: 'expense' as const };
  const after = { ...row('c', '{}'), adds: 'repayment' as const };

  expect(ids(firstUploadOf([row('a', content), row('b', content)], 1))).toEqual(
    ['a', 'b'],
  );
  expect(ids(firstUploadOf([row('a', content), expense], 1))).toEqual(['a']);
  expect(
    ids(firstUploadOf([row('a', content), row('b', content), after], 1)),
  ).toEqual(['a', 'b']);
});
