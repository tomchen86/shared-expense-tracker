import { formatCurrency } from './formats';

// The acceptance tests read every kind of space as an ordinary one, so which space it is, and with
// it whether a line can end between the code and its amount, is checked here.
test.each(['en-US', 'zh-Hant-TW'])(
  'on a phone without a number format for %s, no line ends between a currency code and its amount',
  (tag) => {
    const none = jest.spyOn(Intl, 'NumberFormat').mockImplementation(() => {
      throw new RangeError('No such format');
    });
    try {
      expect(formatCurrency(1234, 'KWD', tag)).toBe('KWD\u00A01.234');
    } finally {
      none.mockRestore();
    }
  },
);
