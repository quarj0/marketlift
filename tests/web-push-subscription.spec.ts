import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

type Service = {
  ensureSubscription: () => Promise<unknown>;
  cancelPendingReconciliation: () => void;
  hasPersistedSubscription: () => boolean;
};
function harness(confirmed = true, delayed = false) {
  const state = { subscribes: 0, writes: 0, unsubscribes: 0 };
  let complete: (value: unknown) => void = () => undefined;
  let started: () => void = () => undefined;
  const subscribed = new Promise<void>((resolve) => { started = resolve; });
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/test', options: {}, toJSON: () => ({ keys: { p256dh: 'browser-public-key', auth: 'browser-auth' } }), unsubscribe: async () => { state.unsubscribes++; return true; } };
  const registration = { pushManager: { getSubscription: async () => null, subscribe: async () => {
    state.subscribes++;
    started();
    return delayed ? new Promise(resolve => { complete = resolve; }) : sub;
  } } };
  const exports: { webPushService?: Service } = {};
  const code = ts.transpileModule(readFileSync('src/services/web-push.service.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, {
    exports,
    require: () => ({ graphqlRequest: async (query: string) => {
      if (query.includes('query WebPushPublicKey')) return { webPushPublicKey: Buffer.alloc(65, 1).toString('base64url') };
      if (query.includes('mutation RegisterWebPushSubscription')) { state.writes++; return { registerWebPushSubscription: confirmed }; }
      return { unregisterWebPushSubscription: true };
    } }),
    window: { PushManager: function () {}, Notification: {}, atob: (value: string) => Buffer.from(value, 'base64').toString('binary') },
    Notification: { permission: 'granted' },
    navigator: { serviceWorker: { getRegistration: async () => registration, ready: Promise.resolve(registration) } },
  });
  return { service: exports.webPushService!, state, subscribed, complete: () => complete(sub) };
}

test('concurrent login and settings registration share a single push subscription', async () => {
  const { service, state } = harness();
  await Promise.all([service.ensureSubscription(), service.ensureSubscription()]);
  expect(state.subscribes).toBe(1);
  expect(state.writes).toBe(1);
  expect(service.hasPersistedSubscription()).toBe(true);
});

test('a browser subscription without API confirmation is not reported as registered', async () => {
  const { service } = harness(false);
  const message = await service.ensureSubscription().then(() => '', (error: Error) => error.message);
  expect(message).toContain('registration was not confirmed');
  expect(service.hasPersistedSubscription()).toBe(false);
});

test('account switching cancels and retires an in-flight subscription', async () => {
  const { service, state, subscribed, complete } = harness(true, true);
  const pending = service.ensureSubscription();
  const rejected = pending.then(() => '', (error: Error) => error.message);
  await subscribed;
  service.cancelPendingReconciliation();
  complete();
  expect(await rejected).toContain('cancelled');
  expect(state.unsubscribes).toBe(1);
  expect(state.writes).toBe(0);
  expect(service.hasPersistedSubscription()).toBe(false);
});
