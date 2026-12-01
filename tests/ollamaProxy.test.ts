import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';

/** Exercise the real Vite proxy against a local HTTP stub, without running a model. */
test('the local Ollama proxy restricts requests and cancels upstream inference', { timeout: 15_000 }, async (t) => {
  const seen: Array<{ url: string | undefined; method: string | undefined; origin: string | undefined }> = [];
  let notifyBody: (() => void) | undefined;
  let notifyUpstreamClosed: (() => void) | undefined;
  const bodyArrived = new Promise<void>((resolve) => { notifyBody = resolve; });
  const upstreamClosed = new Promise<void>((resolve) => { notifyUpstreamClosed = resolve; });
  const upstream = http.createServer((request, response) => {
    seen.push({ url: request.url, method: request.method, origin: request.headers.origin });
    request.resume();
    request.once('end', () => {
      if (request.headers['x-proxy-test-hold'] === '1') {
        // stream:false has no response headers until inference finishes. Keep it pending.
        response.once('close', () => { notifyUpstreamClosed?.(); });
        notifyBody?.();
      } else {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"received":true}');
      }
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const previousUpstream = process.env.OLLAMA_BASE_URL;
  process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
  let vite: ViteDevServer | undefined;
  t.after(async () => {
    if (previousUpstream === undefined) delete process.env.OLLAMA_BASE_URL;
    else process.env.OLLAMA_BASE_URL = previousUpstream;
    // Close pending upstream sockets first so a failing cancellation test cannot hang cleanup.
    upstream.closeAllConnections();
    await Promise.all([
      vite?.close(),
      new Promise<void>((resolve) => upstream.close(() => resolve())),
    ]);
  });
  vite = await createServer({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { port: 0, strictPort: true },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'silent',
  });
  await vite.listen();
  assert.equal(vite.config.server.host, '127.0.0.1');
  const base = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`;

  await t.test('accepts a same-origin JSON POST and forwards the exact chat route', async () => {
    const response = await fetch(`${base}/ollama/api/chat?probe=1`, {
      method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true });
    assert.deepEqual(seen, [{ url: '/api/chat?probe=1', method: 'POST', origin: undefined }]);
  });

  await t.test('rejects foreign and opaque origins without contacting upstream', async () => {
    const count = seen.length;
    for (const origin of ['https://foreign.example', 'null']) {
      const response = await fetch(`${base}/ollama/api/chat`, {
        method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
      });
      assert.equal(response.status, 403);
      await response.text();
    }
    assert.equal(seen.length, count);
  });

  await t.test('rejects simple POST bodies, non-chat paths, and incorrect methods', async () => {
    const count = seen.length;
    const cases: Array<[string, RequestInit, number]> = [
      ['/ollama/api/chat', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' }, 415],
      ['/ollama/api/chat-unexpected', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 404],
      ['/ollama/api/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 404],
      ['/ollama/api/chat', { method: 'GET' }, 405],
    ];
    for (const [path, init, expected] of cases) {
      const response = await fetch(`${base}${path}`, init);
      assert.equal(response.status, expected, `${init.method} ${path}`);
      await response.text();
    }
    assert.equal(seen.length, count);
  });

  await t.test('browser cancellation closes upstream after POST body completes but before response headers', async () => {
    const controller = new AbortController();
    const request = fetch(`${base}/ollama/api/chat`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json', 'x-proxy-test-hold': '1' },
      body: '{}', signal: controller.signal,
    });
    const rejected = assert.rejects(request, { name: 'AbortError' });
    await bodyArrived;
    controller.abort();
    await rejected;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        upstreamClosed,
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(() => reject(new Error('Cancelled request left upstream inference running.')), 1000);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  });
});
