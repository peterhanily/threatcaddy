import type { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import type { Duplex } from 'node:stream';

/** How long an upgrade request may take to become a WebSocket before its socket is closed. */
export const UPGRADE_TIMEOUT_MS = 10_000;

/** The largest WebSocket message the server reads: the API's limit for anonymous requests. */
export const MAX_WS_PAYLOAD_BYTES = 1024 * 1024;

interface UpgradeEmitter {
  on(event: 'upgrade', listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void): unknown;
}

/**
 * Node stops handling errors on a socket once it emits 'upgrade', and
 * @hono/node-ws routes the request asynchronously; only ws's handshake on /ws
 * adds an error handler. A client that reset an upgrade request therefore
 * raised an uncaught exception, which stops the server. Every upgrade socket
 * now has an error handler, and one not answered within the timeout (for
 * example, one whose URL @hono/node-ws cannot parse) is closed; ws clears the
 * timeout once a handshake completes.
 *
 * ws reads a whole message before the app sees it, by default up to 100 MiB,
 * and /ws takes messages before authentication. The handler still drops
 * messages over 64 KB; a message over this limit closes the connection (1009).
 */
export function guardWebSocketUpgrades(
  server: UpgradeEmitter,
  wss: { options: { maxPayload?: number } },
  timeoutMs = UPGRADE_TIMEOUT_MS,
): void {
  wss.options.maxPayload = MAX_WS_PAYLOAD_BYTES;
  server.on('upgrade', (_request, socket) => {
    socket.on('error', () => socket.destroy());
    if (socket instanceof Socket) socket.setTimeout(timeoutMs, () => socket.destroy());
  });
}
