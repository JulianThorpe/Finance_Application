import { render, screen, fireEvent } from '@testing-library/react';
import BalanceChart from './BalanceChart';
import { formatShortDate } from '../lib/dates';

const series = [
  { date: '2026-09-01', balance: 100 }, { date: '2026-09-15', balance: 250 }, { date: '2026-10-01', balance: 250 },
];

test('renders an accessible chart with min/max and date labels', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="Balance up 150%" />);
  expect(screen.getByRole('img', { name: 'Balance up 150%' })).toBeInTheDocument();
  expect(screen.getByText('AUD 250.00')).toBeInTheDocument();
  expect(screen.getByText('AUD 100.00')).toBeInTheDocument();
  expect(screen.getByText(formatShortDate('2026-09-01'))).toBeInTheDocument();
  expect(screen.getByText(formatShortDate('2026-10-01'))).toBeInTheDocument();
});

test('shows the step value under the pointer', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="chart" />);
  const area = screen.getByTestId('chart-area');
  area.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 120, right: 300, bottom: 120, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.pointerMove(area, { clientX: 200 }); // between 15 Sep and 1 Oct → 250
  expect(screen.getByRole('status')).toHaveTextContent(`${formatShortDate('2026-09-15')} · AUD 250.00`);
  fireEvent.pointerLeave(area);
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('lets vertical swipes scroll the page on touch screens', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="chart" />);
  expect(screen.getByTestId('chart-area')).toHaveClass('touch-pan-y');
});

test('arrow keys step through points and Escape clears', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="chart" />);
  const area = screen.getByTestId('chart-area');
  expect(area).toHaveAttribute('tabindex', '0');
  fireEvent.keyDown(area, { key: 'ArrowRight' });
  expect(screen.getByRole('status')).toHaveTextContent(`${formatShortDate('2026-09-01')} · AUD 100.00`);
  fireEvent.keyDown(area, { key: 'ArrowRight' });
  expect(screen.getByRole('status')).toHaveTextContent(`${formatShortDate('2026-09-15')} · AUD 250.00`);
  fireEvent.keyDown(area, { key: 'ArrowLeft' });
  expect(screen.getByRole('status')).toHaveTextContent(`${formatShortDate('2026-09-01')} · AUD 100.00`);
  fireEvent.keyDown(area, { key: 'Escape' });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});
