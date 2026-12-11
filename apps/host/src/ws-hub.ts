import type { RealtimeServerFrame } from "@every-mind/contracts";
import type { ServerWebSocket } from "bun";
import type { Buffer } from "node:buffer";
import { parseRealtimeClientFrame } from "@every-mind/contracts";

export interface WsClientData {
  id: string;
  channels: Set<string>;
}

const HEARTBEAT_MS = 15_000;

export class RealtimeWsHub {
  private readonly hostId: string;
  private readonly clients = new Set<ServerWebSocket<WsClientData>>();

  constructor(hostId: string) {
    this.hostId = hostId;
  }

  open(ws: ServerWebSocket<WsClientData>): void {
    this.clients.add(ws);
    this.send(ws, {
      type: "hello",
      hostId: this.hostId,
      heartbeatMs: HEARTBEAT_MS,
      serverTime: new Date().toISOString(),
    });
  }

  message(ws: ServerWebSocket<WsClientData>, raw: string | Buffer): void {
    const text = typeof raw === "string" ? raw : raw.toString("utf8");
    const frame = parseRealtimeClientFrame(text);
    if (!frame) {
      this.send(ws, { type: "error", message: "Invalid realtime frame." });
      return;
    }
    if (frame.type === "ping") {
      this.send(ws, {
        type: "pong",
        serverTime: new Date().toISOString(),
      });
      return;
    }
    if (frame.type === "subscribe") {
      ws.data.channels.add(frame.channel);
      return;
    }
    if (frame.type === "unsubscribe") {
      ws.data.channels.delete(frame.channel);
    }
  }

  close(ws: ServerWebSocket<WsClientData>): void {
    this.clients.delete(ws);
    ws.data.channels.clear();
  }

  broadcastMapUpdated(mapId: string, batchId: string): void {
    this.broadcastChannel(`map:${mapId}`, {
      type: "map-updated",
      mapId,
      batchId,
    });
  }

  broadcastIngestCompleted(
    sourceId: string,
    mapId: string,
    compiledSlugs: string[],
  ): void {
    this.broadcastChannel(`map:${mapId}`, {
      type: "ingest-completed",
      sourceId,
      mapId,
      compiledSlugs,
    });
  }

  dispose(): void {
    for (const client of [...this.clients]) {
      try {
        client.close(1001, "Host shutting down");
      } catch {
        void 0;
      }
    }
    this.clients.clear();
  }

  private broadcastChannel(channel: string, frame: RealtimeServerFrame): void {
    const payload = JSON.stringify(frame);
    for (const client of [...this.clients]) {
      const subs = client.data.channels;
      if (subs.size > 0 && !subs.has("*") && !subs.has(channel)) {
        continue;
      }
      try {
        client.send(payload);
      } catch {
        this.close(client);
      }
    }
  }

  private send(
    ws: ServerWebSocket<WsClientData>,
    frame: RealtimeServerFrame,
  ): void {
    try {
      ws.send(JSON.stringify(frame));
    } catch {
      this.close(ws);
    }
  }
}
