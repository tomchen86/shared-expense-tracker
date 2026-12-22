import { label, phrase } from './contract';

export const insights = {
  'insights.overflowTitle': label('Totals Too Large', '總額過大'),
  'insights.overflow': label(
    'These totals are too large to show.',
    '無法顯示這麼大的總額。',
  ),
  'insights.total': label('TOTAL SPENT', '支出總額'),
  'insights.show': label('Shows these expenses', '顯示這些支出'),
  'insights.empty': label('No expenses yet', '尚無支出'),
  'insights.emptyHint': label(
    'Add an expense to see spending insights.',
    '新增支出即可查看支出統計。',
  ),
  'insights.emptyRange': label(
    'No Expenses in These Dates',
    '這段期間沒有支出',
  ),
  'insights.changeDates': label(
    'Choose other dates to see spending insights.',
    '選擇其他日期以查看支出統計。',
  ),
  'insights.previous': label('Previous period', '上一個期間'),
  'insights.next': label('Next period', '下一個期間'),
  'insights.chart': label('Chart visualization', '圖表類型'),
  'insights.visualization': label('Visualization', '圖表'),
  'insights.auto': label('Auto', '自動'),
  'insights.donut': label('Donut', '環圈圖'),
  'insights.bar': label('Bar', '長條圖'),
  'insights.title': label('Insights', '統計'),
  'insights.summary': phrase(
    { period: 'text', amount: 'text', countText: 'text' },
    ({ period, amount, countText }) =>
      `Spent in ${period} ${amount}. ${countText}.`,
    ({ period, amount, countText }) =>
      `${period} 支出 ${amount}。${countText}。`,
  ),
  'insights.totalSpoken': phrase(
    { amount: 'text' },
    ({ amount }) => `Total spent ${amount}.`,
    ({ amount }) => `支出總額 ${amount}。`,
  ),
  'insights.totalAndShare': phrase(
    { amount: 'text', share: 'text' },
    ({ amount, share }) => `Total spent ${amount}. Your share ${share}.`,
    ({ amount, share }) => `支出總額 ${amount}。你應分攤 ${share}。`,
  ),
  'insights.noPrevious': phrase(
    { period: 'text' },
    ({ period }) => `No spending in ${period}.`,
    ({ period }) => `${period} 沒有支出。`,
  ),
  'insights.same': phrase(
    { period: 'text' },
    ({ period }) => `Same as ${period}.`,
    ({ period }) => `與 ${period} 相同。`,
  ),
  'insights.more': phrase(
    { amount: 'text', period: 'text', percentText: 'text' },
    ({ amount, period, percentText }) =>
      `${amount} more than ${period}, ${percentText} percent.`,
    ({ amount, period, percentText }) =>
      `比 ${period} 多 ${amount}，增加百分之${percentText}。`,
  ),
  'insights.less': phrase(
    { amount: 'text', period: 'text', percentText: 'text' },
    ({ amount, period, percentText }) =>
      `${amount} less than ${period}, ${percentText} percent.`,
    ({ amount, period, percentText }) =>
      `比 ${period} 少 ${amount}，減少百分之${percentText}。`,
  ),
  'insights.breakdown': label('Breakdown', '分析方式'),
  'insights.paidBy': label('Paid By', '付款人'),
  'insights.stores': phrase(
    { currency: 'text' },
    ({ currency }) => `${currency} stores`,
    ({ currency }) => `${currency} 商店`,
  ),
  'insights.ledgers': phrase(
    { currency: 'text' },
    ({ currency }) => `${currency} ledgers`,
    ({ currency }) => `${currency} 帳本`,
  ),
  'insights.payers': phrase(
    { currency: 'text' },
    ({ currency }) => `${currency} payers`,
    ({ currency }) => `${currency} 付款人`,
  ),
  'insights.categories': phrase(
    { currency: 'text' },
    ({ currency }) => `${currency} categories`,
    ({ currency }) => `${currency} 支出分類`,
  ),
  'insights.row': phrase(
    { name: 'text', amount: 'text', percentText: 'text' },
    ({ name, amount, percentText }) =>
      `${name}, ${amount}, ${percentText} percent`,
    ({ name, amount, percentText }) =>
      `${name}，${amount}，百分之${percentText}`,
  ),
  'insights.expenses': phrase(
    { count: 'count' },
    ({ count }) => `${count} ${count === 1 ? 'expense' : 'expenses'}`,
    ({ count }) => `${count} 筆支出`,
  ),
};
