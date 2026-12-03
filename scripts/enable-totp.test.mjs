// @vitest-environment node
import { vi } from 'vitest';
import { enableTotp } from './enable-totp.mjs';

test('turns on TOTP with a 5-interval clock-skew window and reports the new state', async () => {
  const updateProjectConfig = vi.fn().mockResolvedValue({
    multiFactorConfig: { providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 5 } }] },
  });
  const auth = { projectConfigManager: () => ({ updateProjectConfig }) };
  expect(await enableTotp(auth)).toBe('ENABLED');
  expect(updateProjectConfig).toHaveBeenCalledWith({
    multiFactorConfig: { providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: 5 } }] },
  });
});

test('reports when Firebase did not turn it on', async () => {
  const auth = { projectConfigManager: () => ({ updateProjectConfig: vi.fn().mockResolvedValue({}) }) };
  expect(await enableTotp(auth)).toBe('DISABLED');
});
