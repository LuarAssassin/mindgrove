export type RealtimeClientFrame =
  | { type: "ping" }
  | { type: "subscribe"; channel: string }
  | { type: "unsubscribe"; channel: string };

export type RealtimeServerFrame =
  | {
      type: "hello";
      hostId: string;
      heartbeatMs: number;
      serverTime: string;
    }
  | {
      type: "pong";
      serverTime: string;
    }
  | {
      type: "map-updated";
      mapId: string;
      batchId: string;
    }
  | {
      type: "ingest-completed";
      sourceId: string;
      mapId: string;
      compiledSlugs: string[];
    }
  | {
      type: "error";
      message: string;
    };

export function parseRealtimeClientFrame(
  raw: string,
): RealtimeClientFrame | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || !("type" in parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (record.type === "ping") return { type: "ping" };
    if (
      (record.type === "subscribe" || record.type === "unsubscribe") &&
      typeof record.channel === "string" &&
      record.channel.trim().length > 0
    ) {
      return { type: record.type, channel: record.channel.trim() };
    }
    return null;
  } catch {
    return null;
  }
}
