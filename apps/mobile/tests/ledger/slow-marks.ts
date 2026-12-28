import { recordingMarks } from '../acceptance/recording-marks-stand-in';

/**
 * The phone takes its time over the next marks that it is to keep, `count` of them, until `goOn` is
 * called; `asked` resolves once the app has asked for the first. Undone by `jest.restoreAllMocks`.
 */
export function holdNextMarks(count = Infinity) {
  const { keepMark } = recordingMarks;
  let goOn = () => undefined as void;
  const held = new Promise<void>((resolve) => {
    goOn = resolve;
  });
  const asked = new Promise<void>((resolve) => {
    let left = count;
    jest
      .spyOn(recordingMarks, 'keepMark')
      .mockImplementation(async (...mark) => {
        resolve();
        if (left-- > 0) await held;
        await keepMark(...mark);
      });
  });
  return { asked, goOn };
}
