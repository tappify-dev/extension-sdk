import { Window } from 'happy-dom';
import { populateGlobal } from 'vitest/environments';

/**
 * A Vitest environment that gives tests a DOM from the copy of happy-dom the SDK
 * installs, so an extension can render its contributions without installing a
 * DOM of its own. Point Vitest at the file:
 * `environment: './node_modules/@tappify/extension-sdk/dist/testing/vitest-environment.mjs'`.
 */
type Scope = Record<string | symbol, unknown>;

const environment = {
  name: 'tappify',
  transformMode: 'web' as const,
  viteEnvironment: 'client',
  setup(global: Scope) {
    const window = new Window({
      url: 'http://localhost:3000',
      console: globalThis.console,
      settings: { disableErrorCapturing: true },
    });
    const { keys, originals } = populateGlobal(global, window, {
      bindFunctions: true,
      additionalKeys: ['Request', 'Response', 'MessagePort', 'fetch'],
    });
    return {
      async teardown(scope: Scope) {
        await window.happyDOM.abort();
        window.close();
        keys.forEach(key => delete scope[key]);
        originals.forEach((value, key) => {
          scope[key] = value;
        });
      },
    };
  },
};

export default environment;
