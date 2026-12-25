import { DurableObject } from "cloudflare:workers";
import type { WebSocket as ServerSocket } from "@cloudflare/workers-types";
import type { Bindings } from "./env";

declare const WebSocketPair: new () => { 0: WebSocket; 1: ServerSocket };

/** Holds one user's open notification sockets. They hibernate, so an idle connection costs nothing. */
export class NotificationHub extends DurableObject<Bindings> {
  async fetch(request: Request) {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ unread: Number(request.headers.get("x-unread")) }));
    // A browser that offered subprotocols closes the socket unless one of them is accepted.
    const headers: HeadersInit = request.headers.has("sec-websocket-protocol") ? { "Sec-WebSocket-Protocol": "lifereview" } : {};
    return new Response(null, { status: 101, headers, webSocket: client } as ResponseInit);
  }

  async push(unread: number) {
    for (const socket of this.ctx.getWebSockets()) socket.send(JSON.stringify({ unread }));
  }

  async webSocketMessage() {}
}
