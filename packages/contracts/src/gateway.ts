export type ModelApiFormat =
  | "openai-completions"
  | "openai-responses"
  | "anthropic-messages"
  | "google-generative-ai";

export interface ModelProviderConfig {
  id: string;
  name: string;
  apiFormat: ModelApiFormat;
  baseUrl: string;
  defaultModelId: string;
  models: string[];
  hasApiKey: boolean;
  codingPlan: boolean;
  enabled: boolean;
  updatedAt: string;
}

export interface UpsertModelProviderInput {
  id: string;
  name: string;
  apiFormat: ModelApiFormat;
  baseUrl: string;
  apiKey?: string;
  defaultModelId?: string;
  models?: string[];
  codingPlan?: boolean;
  enabled?: boolean;
}

export interface ModelDescriptor {
  providerId: string;
  modelId: string;
  displayName: string;
  contextWindow?: number;
  supportsReasoning?: boolean;
}

export interface ModelTarget {
  providerId: string;
  modelId: string;
}

export interface GatewaySelection {
  compileModel?: ModelTarget;
  chatModel?: ModelTarget;
}
