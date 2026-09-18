/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

cleanupOutdatedCaches();
// __WB_MANIFEST is replaced at build time with the list of files to precache.
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation fallback: serve the precached app shell (index.html) for any
// navigation request, so the app boots on a cold offline load.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));
