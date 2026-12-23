import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { handoff } from './handoff';

const words = handoff<string>();
let links: string[] = [];

function Sender({ says }: { says: string[] }) {
  const send = words.useSend();
  links = says.map(send);
  return null;
}

function Receiver({ link }: { link?: string }) {
  return <Text>{words.useReceived(link) ?? 'nothing'}</Text>;
}

const received = () => screen.getByText(/./).props.children;

beforeEach(() => {
  links = [];
});

test('the opened screen gets what was sent last, and keeps it', async () => {
  const { rerender } = await render(<Sender says={['taxi']} />);
  const [link] = links;
  await rerender(
    <>
      <Sender says={['taxi']} />
      <Receiver link={link} />
    </>,
  );
  expect(received()).toBe('taxi');
  // The sender's next link is the same one, so two presses open one screen.
  await rerender(
    <>
      <Sender says={['dinner']} />
      <Receiver link={link} />
    </>,
  );
  expect(links).toEqual([link]);
  expect(received()).toBe('taxi');
  // Opened again, also after a read error, it gets it again.
  await rerender(
    <>
      <Sender says={['dinner']} />
      <Receiver key="again" link={link} />
    </>,
  );
  expect(received()).toBe('dinner');
});

test('nothing is left once the sender is gone, nor for a link without one', async () => {
  const { rerender } = await render(<Sender says={['taxi']} />);
  const [link] = links;
  await rerender(<></>);
  await rerender(<Receiver link={link} />);
  expect(received()).toBe('nothing');
  await rerender(<Receiver key="none" />);
  expect(received()).toBe('nothing');
});
