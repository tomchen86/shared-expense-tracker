import { translate } from '../ui/i18n';
import {
  afterComingBack,
  datesOf,
  earlierPeriod,
  emptyPeriodName,
  hasNext,
  insightsParams,
  onPeriod,
  optionOf,
  periodMenu,
  periodName,
  periodOf,
  periodOptions,
  stepped,
  type Period,
} from './list-period';

const DAY = '2026-01-15';
const month = (key: string): Period => ({ kind: 'month', key });
const year = (key: string): Period => ({ kind: 'year', key });

const quarter = (key: string): Period => ({ kind: 'quarter', key });
const fortnight = (key: string): Period => ({ kind: 'fortnight', key });
const last3Months = (through: string): Period => ({
  kind: 'last3Months',
  through,
});
const t = translate('en-US');
const PAYDAY = '2026-01-02';
const EVERY = { fortnight: true, quarter: true, payday: PAYDAY };
const ids = (options: { id: string }[]) => options.map(({ id }) => id);

test('Date and the menu of the period name offer the optional periods that are on', () => {
  const none = { fortnight: false, quarter: false, payday: PAYDAY };
  expect(ids(periodOptions(t, none))).toEqual([
    'thisMonth',
    'last3Months',
    'thisYear',
    'all',
    'custom',
  ]);
  expect(ids(periodOptions(t, EVERY))).toEqual([
    'thisMonth',
    'last3Months',
    'fortnight',
    'quarter',
    'thisYear',
    'all',
    'custom',
  ]);
  expect(periodMenu(t, none).map(({ name }) => name)).toEqual([
    'This Month',
    'Last 3 Months',
    'This Year',
    'All Time',
    'Select Month…',
    'Select Year…',
    'Custom Range…',
  ]);
});

test('each option of the Date list stands for a period that is that option again', () => {
  const options = periodOptions(t, EVERY);
  const optionId = (period: Period, day = DAY) =>
    optionOf(options, period, day, PAYDAY)?.id;
  for (const id of ids(options))
    expect(optionId(periodOf(id, DAY, PAYDAY))).toBe(id);
  expect(optionId(month('2025-11'))).toBeUndefined();
  expect(optionId(year('2025'))).toBeUndefined();
  expect(optionId(quarter('2025-10'))).toBeUndefined();
  // Up to another day of this month it is the same three months, and next month it is not.
  expect(optionId(last3Months('2026-01-02'))).toBe('last3Months');
  expect(optionId(last3Months('2026-01-02'), '2026-02-01')).toBeUndefined();
  // A period that is turned off is no option.
  expect(
    optionOf(
      periodOptions(t, { ...EVERY, quarter: false }),
      quarter('2026-01'),
      DAY,
      PAYDAY,
    ),
  ).toBeUndefined();
});

test('fortnights are counted from Payday, also before it and over a change of clocks', () => {
  const on = (day: string) => periodOf('fortnight', day, PAYDAY);
  expect(on('2026-01-02')).toEqual(fortnight('2026-01-02'));
  expect(on('2026-01-15')).toEqual(fortnight('2026-01-02'));
  expect(on('2026-01-16')).toEqual(fortnight('2026-01-16'));
  expect(on('2026-01-01')).toEqual(fortnight('2025-12-19'));
  expect(on('2026-04-09')).toEqual(fortnight('2026-03-27'));
  expect(datesOf({ period: fortnight('2026-03-27') }, DAY)).toEqual({
    from: '2026-03-27',
    to: '2026-04-09',
  });
});

test('a period reaches from its first day to its last', () => {
  expect(datesOf({ period: month('2024-02') }, DAY)).toEqual({
    from: '2024-02-01',
    to: '2024-02-29',
  });
  expect(datesOf({ period: year('2025') }, DAY)).toEqual({
    from: '2025-01-01',
    to: '2025-12-31',
  });
  expect(datesOf({ period: last3Months(DAY) }, DAY)).toEqual({
    from: '2025-11-01',
    to: DAY,
  });
  expect(datesOf({ period: quarter('2025-10') }, DAY)).toEqual({
    from: '2025-10-01',
    to: '2025-12-31',
  });
  expect(datesOf({ period: { kind: 'all' } }, DAY)).toBeUndefined();
});

test('a custom range starts on this month and puts the earlier of its two days first', () => {
  const custom: Period = { kind: 'custom' };
  expect(datesOf({ period: custom }, DAY)).toEqual({
    from: '2026-01-01',
    to: DAY,
  });
  expect(
    datesOf(
      { period: custom, range: { from: '2025-10-20', to: '2025-10-05' } },
      DAY,
    ),
  ).toEqual({ from: '2025-10-05', to: '2025-10-20' });
});

test('names a period as the period row does', () => {
  const name = (period: Period) => periodName(period, 'All Time', 'en-US');
  expect(name(month('2025-12'))).toBe('December 2025');
  expect(name(year('2025'))).toBe('2025');
  expect(name(quarter('2025-10'))).toBe('2025 Q4');
  expect(name(fortnight('2025-12-19'))).toBe('Dec 19, 2025 – Jan 1, 2026');
  expect(name(last3Months(DAY))).toBe('Nov 2025 – Jan 2026');
  expect(name(last3Months('2026-10-30'))).toBe('Aug – Oct 2026');
  expect(name({ kind: 'custom' })).toBe('Custom Range');
  expect(name({ kind: 'all' })).toBe('All Time');
  expect(periodName({ kind: 'all' }, 'Group Total')).toBe('Group Total');
});

test('names an empty custom range by its days, and any other period by its name', () => {
  expect(
    emptyPeriodName(
      {
        period: { kind: 'custom' },
        range: { from: '2026-01-10', to: '2026-01-02' },
      },
      DAY,
      'en-US',
    ),
  ).toBe('Jan 2, 2026 – Jan 10, 2026');
  expect(emptyPeriodName({ period: month('2026-01') }, DAY, 'en-US')).toBe(
    'January 2026',
  );
});

test('steps over the turn of a year, and not past this month or this year', () => {
  expect(stepped({ kind: 'month', key: '2026-01' }, -1)).toEqual(
    month('2025-12'),
  );
  expect(stepped({ kind: 'month', key: '2025-12' }, 1)).toEqual(
    month('2026-01'),
  );
  expect(stepped({ kind: 'year', key: '2026' }, -1)).toEqual(year('2025'));
  expect(stepped({ kind: 'quarter', key: '2026-01' }, -1)).toEqual(
    quarter('2025-10'),
  );
  expect(stepped({ kind: 'fortnight', key: '2025-12-19' }, 1)).toEqual(
    fortnight('2026-01-02'),
  );
  expect(hasNext({ kind: 'month', key: '2025-12' }, DAY)).toBe(true);
  expect(hasNext({ kind: 'month', key: '2026-01' }, DAY)).toBe(false);
  expect(hasNext({ kind: 'month', key: '2026-02' }, DAY)).toBe(false);
  expect(hasNext({ kind: 'year', key: '2025' }, DAY)).toBe(true);
  expect(hasNext({ kind: 'year', key: '2026' }, DAY)).toBe(false);
});

test('opens Insights on the month, the year, the days of any other range, and all dates', () => {
  expect(insightsParams({ period: month('2025-12') }, DAY)).toEqual({
    period: '2025-12',
  });
  expect(insightsParams({ period: year('2025') }, DAY)).toEqual({
    period: '2025',
  });
  expect(insightsParams({ period: last3Months(DAY) }, DAY)).toEqual({
    from: '2025-11-01',
    to: DAY,
  });
  expect(insightsParams({ period: quarter('2025-10') }, DAY)).toEqual({
    from: '2025-10-01',
    to: '2025-12-31',
  });
  // As the two fields have them, even with the later one first.
  const range = { from: '2025-10-20', to: '2025-10-05' };
  expect(insightsParams({ period: { kind: 'custom' }, range }, DAY)).toEqual(
    range,
  );
  expect(insightsParams({ period: { kind: 'all' } }, DAY)).toEqual({
    period: 'all',
  });
});

test('offers the month, or from a year the year, of the latest expense before the period', () => {
  const dates = ['2026-01-10', '2025-08-15', '2024-03-05'];
  expect(earlierPeriod(month('2025-12'), '2025-12-01', dates)).toEqual(
    month('2025-08'),
  );
  expect(earlierPeriod(year('2025'), '2025-01-01', dates)).toEqual(
    year('2024'),
  );
  expect(earlierPeriod(month('2024-01'), '2024-01-01', dates)).toBeUndefined();
});

test('a list put on this month or this year follows the calendar on coming back, and no other does', () => {
  const later = '2027-02-03';
  expect(
    afterComingBack(onPeriod(month('2026-01'), DAY), later).period,
  ).toEqual(month('2027-02'));
  expect(afterComingBack(onPeriod(year('2026'), DAY), later).period).toEqual(
    year('2027'),
  );
  expect(
    afterComingBack(onPeriod(month('2025-12'), DAY), later).period,
  ).toEqual(month('2025-12'));
  expect(afterComingBack(onPeriod(year('2025'), DAY), later).period).toEqual(
    year('2025'),
  );
  // A month that stopped being this month while the app stayed in front still follows.
  const october = onPeriod(month('2026-10'), '2026-10-31');
  expect(afterComingBack(october, '2026-11-01').period).toEqual(
    month('2026-11'),
  );
  expect(
    afterComingBack(afterComingBack(october, '2026-11-01'), '2026-12-01')
      .period,
  ).toEqual(month('2026-12'));
  expect(
    afterComingBack(onPeriod(quarter('2026-01'), DAY), later).period,
  ).toEqual(quarter('2027-01'));
  expect(
    afterComingBack(onPeriod(quarter('2025-10'), DAY), later).period,
  ).toEqual(quarter('2025-10'));
  // By the Payday it was chosen with.
  expect(
    afterComingBack(onPeriod(fortnight('2026-01-02'), DAY), '2026-01-31')
      .period,
  ).toEqual(fortnight('2026-01-30'));
  expect(
    afterComingBack(onPeriod(last3Months(DAY), DAY), '2026-01-31').period,
  ).toEqual(last3Months('2026-01-31'));
  const range = { from: '2026-01-01', to: DAY };
  expect(
    afterComingBack(onPeriod({ kind: 'custom' }, DAY, range), later),
  ).toEqual(onPeriod({ kind: 'custom' }, DAY, range));
});
