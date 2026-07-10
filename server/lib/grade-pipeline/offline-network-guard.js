import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';

const LIVE_ENV_KEYS = [
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'GOOGLE_API_KEY',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_ANON_KEY',
  'MAKE_WEBHOOK_URL',
  'MAKE_PARSE_WEBHOOK_URL',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'INTERNAL_API_SECRET',
];

const NETWORK_METHODS = [
  [http, 'request'],
  [http, 'get'],
  [https, 'request'],
  [https, 'get'],
  [net, 'connect'],
  [net, 'createConnection'],
  [tls, 'connect'],
];

function blockedNetworkCall() {
  throw new Error('fixture replay 禁止任何網路呼叫');
}

export function assertFixtureMode(mode) {
  const normalized = String(mode ?? 'fixture').trim().toLowerCase();
  if (normalized !== 'fixture') {
    throw new Error(
      `此 runner 僅允許 mode=fixture；收到 mode=${normalized}。` +
      'live 必須走獨立、人工核准且有預算閘門的流程。',
    );
  }
  return normalized;
}

export async function withOfflineNetworkGuard(callback) {
  const originalFetch = globalThis.fetch;
  const previousMode = process.env.PIPELINE_MODE;
  const previousValues = new Map(LIVE_ENV_KEYS.map((key) => [key, process.env[key]]));
  const previousNetworkMethods = NETWORK_METHODS.map(([module, name]) => [module, name, module[name]]);

  globalThis.fetch = async () => blockedNetworkCall();
  for (const [module, name] of NETWORK_METHODS) module[name] = blockedNetworkCall;
  process.env.PIPELINE_MODE = 'fixture';
  for (const key of LIVE_ENV_KEYS) delete process.env[key];

  try {
    return await callback();
  } finally {
    if (originalFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = originalFetch;
    for (const [module, name, original] of previousNetworkMethods) module[name] = original;

    if (previousMode === undefined) delete process.env.PIPELINE_MODE;
    else process.env.PIPELINE_MODE = previousMode;

    for (const [key, value] of previousValues) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
