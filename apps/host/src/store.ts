import type {
  GatewaySelection,
  ModelApiFormat,
  ModelProviderConfig,
  UpsertModelProviderInput,
} from "@every-mind/contracts";
import type { Buffer } from "node:buffer";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { Database } from "bun:sqlite";
import { isSealedText, loadSecretKey, sealText, unsealText } from "./secret.ts";

export interface StoredModelProvider extends ModelProviderConfig {
  apiKey: string;
}

interface ProviderRow {
  id: string;
  name: string;
  api_format: string;
  base_url: string;
  api_key: string;
  default_model_id: string;
  models_json: string;
  coding_plan: number;
  enabled: number;
  updated_at: string;
}

interface ProviderPreset {
  id: string;
  name: string;
  apiFormat: ModelApiFormat;
  baseUrl: string;
  defaultModelId: string;
  models: string[];
  codingPlan: boolean;
}

const DEFAULT_PRESETS: readonly ProviderPreset[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    apiFormat: "openai-completions",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModelId: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    codingPlan: false,
  },
  {
    id: "openai",
    name: "OpenAI",
    apiFormat: "openai-responses",
    baseUrl: "https://api.openai.com/v1",
    defaultModelId: "gpt-4.1",
    models: ["gpt-4.1", "gpt-4.1-mini", "o4-mini"],
    codingPlan: false,
  },
  {
    id: "anthropic",
    name: "Anthropic",
    apiFormat: "anthropic-messages",
    baseUrl: "https://api.anthropic.com",
    defaultModelId: "claude-sonnet-4-20250514",
    models: ["claude-sonnet-4-20250514"],
    codingPlan: false,
  },
  {
    id: "gemini",
    name: "Google Gemini",
    apiFormat: "google-generative-ai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModelId: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    codingPlan: false,
  },
];

const SELECTION_KEY = "gateway_selection";

function isModelApiFormat(value: string): value is ModelApiFormat {
  return (
    value === "openai-completions" ||
    value === "openai-responses" ||
    value === "anthropic-messages" ||
    value === "google-generative-ai"
  );
}

function parseModelsJson(raw: string, fallbackModel: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const items = parsed
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (items.length > 0) return [...new Set(items)];
    }
  } catch {
    void 0;
  }
  return fallbackModel ? [fallbackModel] : [];
}

function stripPublicProvider(stored: StoredModelProvider): ModelProviderConfig {
  const { apiKey: _unused, ...rest } = stored;
  return rest;
}

export class HostStore {
  readonly dataDir: string;
  readonly dbPath: string;
  private readonly db: Database;
  private readonly secretKey: Buffer;

  constructor(dataDir: string) {
    this.dataDir = resolve(dataDir);
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    this.secretKey = loadSecretKey(this.dataDir);
    this.dbPath = join(this.dataDir, "mindgrove.db");
    this.db = new Database(this.dbPath, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS model_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        api_format TEXT NOT NULL,
        base_url TEXT NOT NULL,
        api_key TEXT NOT NULL DEFAULT '',
        default_model_id TEXT NOT NULL,
        models_json TEXT NOT NULL DEFAULT '[]',
        coding_plan INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    this.sealUnencryptedRows();
    this.seedDefaultsIfEmpty();
  }

  private sealUnencryptedRows(): void {
    const rows = this.db
      .query<{ id: string; api_key: string }, []>(
        "SELECT id, api_key FROM model_providers WHERE api_key != ''",
      )
      .all();
    for (const row of rows) {
      if (!isSealedText(row.api_key)) {
        this.db
          .query("UPDATE model_providers SET api_key = ? WHERE id = ?")
          .run(sealText(this.secretKey, row.api_key), row.id);
      }
    }
  }

  private seedDefaultsIfEmpty(): void {
    const countRow = this.db
      .query<{ cnt: number }, []>("SELECT COUNT(*) AS cnt FROM model_providers")
      .get();
    if ((countRow?.cnt ?? 0) > 0) return;
    const now = new Date().toISOString();
    const stmt = this.db.query(`
      INSERT INTO model_providers (
        id, name, api_format, base_url, api_key, default_model_id,
        models_json, coding_plan, enabled, updated_at
      ) VALUES (?, ?, ?, ?, '', ?, ?, ?, 1, ?)
    `);
    for (const preset of DEFAULT_PRESETS) {
      stmt.run(
        preset.id,
        preset.name,
        preset.apiFormat,
        preset.baseUrl,
        preset.defaultModelId,
        JSON.stringify(preset.models),
        preset.codingPlan ? 1 : 0,
        now,
      );
    }
  }

  private mapRow(row: ProviderRow): StoredModelProvider {
    const apiKey = unsealText(this.secretKey, row.api_key);
    const apiFormat = isModelApiFormat(row.api_format)
      ? row.api_format
      : "openai-completions";
    const models = parseModelsJson(row.models_json, row.default_model_id);
    return {
      id: row.id,
      name: row.name,
      apiFormat,
      baseUrl: row.base_url,
      defaultModelId: row.default_model_id,
      models,
      apiKey,
      hasApiKey: apiKey.trim().length > 0,
      codingPlan: row.coding_plan !== 0,
      enabled: row.enabled !== 0,
      updatedAt: row.updated_at,
    };
  }

  listStoredProviders(): StoredModelProvider[] {
    const rows = this.db
      .query<ProviderRow, []>(
        "SELECT * FROM model_providers ORDER BY coding_plan DESC, id ASC",
      )
      .all();
    return rows.map((row) => this.mapRow(row));
  }

  listProviders(): ModelProviderConfig[] {
    return this.listStoredProviders().map((item) => stripPublicProvider(item));
  }

  getStoredProvider(id: string): StoredModelProvider | null {
    const norm = id.trim().toLowerCase();
    const row = this.db
      .query<ProviderRow, [string]>(
        "SELECT * FROM model_providers WHERE id = ?",
      )
      .get(norm);
    return row ? this.mapRow(row) : null;
  }

  getProvider(id: string): ModelProviderConfig | null {
    const stored = this.getStoredProvider(id);
    return stored ? stripPublicProvider(stored) : null;
  }

  upsertProvider(
    input: UpsertModelProviderInput,
    now = new Date().toISOString(),
  ): ModelProviderConfig {
    const id = input.id.trim().toLowerCase();
    if (!id || !/^[\w-]+$/.test(id)) {
      throw new Error(`Invalid provider id: ${input.id}`);
    }
    const existing = this.getStoredProvider(id);
    const nextRawKey =
      input.apiKey === undefined
        ? (existing?.apiKey ?? "")
        : input.apiKey.trim();
    const sealedKey = nextRawKey ? sealText(this.secretKey, nextRawKey) : "";
    const modelsList =
      input.models && input.models.length > 0
        ? [
            ...new Set(
              input.models.map((m) => m.trim()).filter((m) => m.length > 0),
            ),
          ]
        : (existing?.models ?? []);
    const defaultModelId =
      input.defaultModelId?.trim() ||
      modelsList[0] ||
      existing?.defaultModelId ||
      "gpt-4.1";
    const mergedModels = modelsList.includes(defaultModelId)
      ? modelsList
      : [defaultModelId, ...modelsList];
    const codingPlan = input.codingPlan ?? existing?.codingPlan ?? false;
    const enabled = input.enabled ?? existing?.enabled ?? true;

    this.db
      .query(`
        INSERT INTO model_providers (
          id, name, api_format, base_url, api_key, default_model_id,
          models_json, coding_plan, enabled, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          api_format = excluded.api_format,
          base_url = excluded.base_url,
          api_key = excluded.api_key,
          default_model_id = excluded.default_model_id,
          models_json = excluded.models_json,
          coding_plan = excluded.coding_plan,
          enabled = excluded.enabled,
          updated_at = excluded.updated_at
      `)
      .run(
        id,
        input.name.trim() || id,
        input.apiFormat,
        input.baseUrl.trim().replace(/\/+$/, ""),
        sealedKey,
        defaultModelId,
        JSON.stringify(mergedModels),
        codingPlan ? 1 : 0,
        enabled ? 1 : 0,
        now,
      );

    const saved = this.getProvider(id)!;
    const currentSelection = this.getSelection();
    if (saved.hasApiKey && saved.enabled && !currentSelection.compileModel) {
      this.setSelection({
        compileModel: { providerId: saved.id, modelId: saved.defaultModelId },
        chatModel: currentSelection.chatModel ?? {
          providerId: saved.id,
          modelId: saved.defaultModelId,
        },
      });
    }
    return saved;
  }

  updateProviderModels(
    id: string,
    models: readonly string[],
    now = new Date().toISOString(),
  ): ModelProviderConfig | null {
    const existing = this.getStoredProvider(id);
    if (!existing) return null;
    const cleaned = [
      ...new Set(models.map((m) => m.trim()).filter((m) => m.length > 0)),
    ];
    if (cleaned.length === 0) return stripPublicProvider(existing);
    const defaultModelId = cleaned.includes(existing.defaultModelId)
      ? existing.defaultModelId
      : cleaned[0]!;
    this.db
      .query(
        "UPDATE model_providers SET default_model_id = ?, models_json = ?, updated_at = ? WHERE id = ?",
      )
      .run(defaultModelId, JSON.stringify(cleaned), now, existing.id);
    return this.getProvider(existing.id);
  }

  deleteProvider(id: string): boolean {
    const norm = id.trim().toLowerCase();
    const res = this.db
      .query("DELETE FROM model_providers WHERE id = ?")
      .run(norm);
    return res.changes > 0;
  }

  getSelection(): GatewaySelection {
    const row = this.db
      .query<{ value: string }, [string]>(
        "SELECT value FROM settings WHERE key = ?",
      )
      .get(SELECTION_KEY);
    if (!row) return {};
    try {
      const parsed = JSON.parse(row.value) as GatewaySelection;
      return {
        ...(parsed.compileModel ? { compileModel: parsed.compileModel } : {}),
        ...(parsed.chatModel ? { chatModel: parsed.chatModel } : {}),
      };
    } catch {
      return {};
    }
  }

  setSelection(selection: GatewaySelection): GatewaySelection {
    const clean: GatewaySelection = {
      ...(selection.compileModel
        ? { compileModel: selection.compileModel }
        : {}),
      ...(selection.chatModel ? { chatModel: selection.chatModel } : {}),
    };
    this.db
      .query(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      )
      .run(SELECTION_KEY, JSON.stringify(clean));
    return clean;
  }

  close(): void {
    this.db.close();
  }
}
