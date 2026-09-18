import { render, screen, act } from '@testing-library/react';
import SyncStatus from './SyncStatus';

test('reflects offline events', () => {
  render(<SyncStatus />);
  act(() => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    window.dispatchEvent(new Event('offline'));
  });
  expect(screen.getByText(/offline/i)).toBeInTheDocument();
});
