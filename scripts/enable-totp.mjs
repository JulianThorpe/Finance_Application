// Turns on authenticator-app (TOTP) two-factor sign-in for the Firebase project.
// The Firebase console has no switch for this; it needs the Admin SDK, and the
// project must already be upgraded to Identity Platform.
//
// Usage (see docs/setup-firebase.md, section 5):
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/enable-totp.mjs [projectId]
// The project id defaults to the one in .firebaserc.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// Codes from up to five 30-second intervals either side are accepted, for a phone clock that has drifted.
const ADJACENT_INTERVALS = 5;

export async function enableTotp(auth) {
  const config = await auth.projectConfigManager().updateProjectConfig({
    multiFactorConfig: {
      providerConfigs: [{ state: 'ENABLED', totpProviderConfig: { adjacentIntervals: ADJACENT_INTERVALS } }],
    },
  });
  const totp = config.multiFactorConfig?.providerConfigs?.find((p) => p.totpProviderConfig);
  return totp?.state ?? 'DISABLED';
}

async function main() {
  const projectId = process.argv[2]
    ?? JSON.parse(readFileSync(new URL('../.firebaserc', import.meta.url), 'utf8')).projects.default;
  initializeApp({ credential: applicationDefault(), projectId });
  const state = await enableTotp(getAuth());
  console.log(`TOTP two-factor sign-in for ${projectId}: ${state}`);
  if (state !== 'ENABLED') process.exitCode = 1;
}

// Only talk to Firebase when run directly, not when a test imports enableTotp.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`Couldn't enable TOTP: ${err.message}`);
    process.exitCode = 1;
  });
}
