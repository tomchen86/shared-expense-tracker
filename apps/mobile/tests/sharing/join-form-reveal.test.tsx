import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { JoinForm, useJoinForm } from '../../src/sharing/join-form';
import type { FormPage } from '../../src/sharing/use-join-group';
import { RevealContext } from '../../src/ui/use-reveal';
import { BRISBANE_CARD, SAME_NAME } from '../acceptance/sharing-join-app';

// Which part of Join Group's form is brought into sight, and when: at each tap on Send that sent
// nothing, also when the sentence that says why is there already and was scrolled away.

const page: FormPage = {
  kind: 'form',
  card: BRISBANE_CARD,
  link: { code: 'code', secret: 'secret' },
};

function Form() {
  const form = useJoinForm(page, 'Casey K.', jest.fn())!;
  return (
    <>
      <Text onPress={form.send}>Send</Text>
      <JoinForm form={form} />
    </>
  );
}

test('the row of a taken name is brought into sight at each tap on Send', async () => {
  const reveal = jest.fn();
  await render(
    <RevealContext value={reveal}>
      <Form />
    </RevealContext>,
  );
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'casey');
  expect(reveal).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Send'));
  expect(screen.getByText(SAME_NAME)).toBeOnTheScreen();
  expect(reveal).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByText('Send'));
  expect(reveal).toHaveBeenCalledTimes(2);
  expect(reveal.mock.calls[0][0].current).toBeTruthy();
});
