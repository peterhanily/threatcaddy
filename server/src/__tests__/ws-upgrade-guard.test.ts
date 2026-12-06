import { connect, type AddressInfo } from 'node:net';
import { serve, type ServerType } from '@hono/node-server';
import { createNodeWebSocket } from '@hono/node-ws';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { guardWebSocketUpgrades, MAX_WS_PAYLOAD_BYTES } from '../ws/upgrade-guard.js';

const servers: ServerType[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise(resolve => server.close(resolve))));
});

/** A server wired like index.ts: @hono/node-ws on the API listener, then the guard. */
async function start(timeoutMs?: number): Promise<number> {
  const app = new Hono();
  const { injectWebSocket, upgradeWebSocket, wss } = createNodeWebSocket({ app });
  app.get('/ws', upgradeWebSocket(() => ({
    onMessage: (event, ws) => ws.send(`received ${String(event.data).length}`),
  })));
  app.get('/plain', c => c.text('ok'));
  app.get('/slow', async c => {
    await new Promise(resolve => setTimeout(resolve, 1_000));
    return c.text('late');
  });
  const server = await new Promise<ServerType>(resolve => {
    const listening = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, () => resolve(listening));
  });
  servers.push(server);
  injectWebSocket(server);
  guardWebSocketUpgrades(server, wss, timeoutMs);
  return (server.address() as AddressInfo).port;
}

/** Sends an upgrade request and resets the connection without reading the answer. */
function resetUpgrade(port: number, path: string, upgrade: string): Promise<void> {
  return new Promise(resolve => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nUpgrade: ${upgrade}\r\nConnection: Upgrade\r\n`
        + 'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n');
      setImmediate(() => { socket.resetAndDestroy(); resolve(); });
    });
    socket.on('error', () => {});
  });
}

function openSocket(port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.addEventListener('open', () => resolve(ws), { once: true });
    ws.addEventListener('error', () => reject(new Error('WebSocket did not open')), { once: true });
  });
}

describe('WebSocket upgrade guard', () => {
  it('keeps serving after clients reset upgrade requests on any path', async () => {
    const port = await start();
    for (let attempt = 0; attempt < 10; attempt++) {
      await resetUpgrade(port, '/plain', 'websocket');
      await resetUpgrade(port, '/ws', 'foo');
    }
    await new Promise(resolve => setTimeout(resolve, 100));
    const response = await fetch(`http://127.0.0.1:${port}/plain`);
    expect(await response.text()).toBe('ok');
  });

  it('closes an upgrade request that is not answered in time', async () => {
    const port = await start(100);
    const socket = connect(port, '127.0.0.1');
    socket.on('error', () => {});
    const closed = new Promise(resolve => socket.on('close', resolve));
    socket.write('GET /slow HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    const started = Date.now();
    await closed;
    expect(Date.now() - started).toBeLessThan(900);
  });

  it('leaves a completed WebSocket open past the upgrade timeout', async () => {
    const port = await start(100);
    const ws = await openSocket(port);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(ws.readyState).toBe(WebSocket.OPEN);
    const reply = new Promise(resolve => ws.addEventListener('message', event => resolve(event.data), { once: true }));
    ws.send('hello');
    expect(await reply).toBe('received 5');
    ws.close();
  });

  it('closes a connection whose message exceeds the limit before reading it', async () => {
    const port = await start();
    const ws = await openSocket(port);
    const closed = new Promise<number>(resolve => ws.addEventListener('close', event => resolve(event.code), { once: true }));
    ws.send(new Uint8Array(MAX_WS_PAYLOAD_BYTES + 1));
    expect(await closed).toBe(1009);
  });
});
