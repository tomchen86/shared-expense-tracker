import type { Translate } from './index';

const longNames = [
  'period.january',
  'period.february',
  'period.march',
  'period.april',
  'period.may',
  'period.june',
  'period.july',
  'period.august',
  'period.september',
  'period.october',
  'period.november',
  'period.december',
] as const;
const shortNames = [
  'period.shortJanuary',
  'period.shortFebruary',
  'period.shortMarch',
  'period.shortApril',
  'period.shortMay',
  'period.shortJune',
  'period.shortJuly',
  'period.shortAugust',
  'period.shortSeptember',
  'period.shortOctober',
  'period.shortNovember',
  'period.shortDecember',
] as const;

export function monthOnly(month: number, t: Translate, short = false) {
  return t((short ? shortNames : longNames)[month - 1]);
}
