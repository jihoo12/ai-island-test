import { defineConfig, loadEnv } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function guardChatProxy(request: IncomingMessage, response: ServerResponse, next: () => void) {
  const path = request.url?.split('?')[0] ?? '';
  if (!path.startsWith('/ollama')) { next(); return; }
  let status = 0;
  if (path !== '/ollama/api/chat') status = 404;
  else if (request.method !== 'POST') status = 405;
  else if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) status = 415;
  const origin = request.headers.origin;
  if (origin) {
    try {
      const url = new URL(origin);
      if (!['http:', 'https:'].includes(url.protocol) || url.host !== request.headers.host) status = 403;
    } catch { status = 403; }
  }
  if (status) {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'Only same-origin JSON POST requests to /ollama/api/chat are allowed.' }));
    return;
  }
  next();
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Only this local server knows the upstream address. Do not expose Ollama to the LAN.
  const proxy = {
    '^/ollama/api/chat(?:\\?.*)?$': {
      target: env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/ollama/, ''),
      configure: (server: import('vite').HttpProxy.Server) => {
        // This is a same-origin local proxy, so Ollama's browser CORS allowlist is not needed.
        server.on('proxyReq', (request, _incoming, response) => {
          request.removeHeader('origin');
          // Abort inference even when the browser cancels before Ollama sends response headers.
          response.once('close', () => { if (!response.writableEnded) request.destroy(); });
        });
      },
    },
  };
  return {
    plugins: [react(), tailwindcss(), {
      name: 'local-ollama-chat',
      configureServer(server) { server.middlewares.use(guardChatProxy); },
      configurePreviewServer(server) { server.middlewares.use(guardChatProxy); },
    }],
    server: { host: '127.0.0.1', port: 3000, strictPort: true, proxy },
    preview: { host: '127.0.0.1', port: 3000, strictPort: true, proxy },
  };
});
