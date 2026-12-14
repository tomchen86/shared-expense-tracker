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

test('sends nothing of content that is no JSON', () => {
  expect(() => eventPlaintext('{id:"e1"}')).toThrow(SyntaxError);
});
