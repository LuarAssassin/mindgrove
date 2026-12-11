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
  hasApiKey: boolean;
  codingPlan: boolean;
  enabled: boolean;
}

export interface ModelDescriptor {
  providerId: string;
  modelId: string;
  displayName: string;
  contextWindow?: number;
  supportsReasoning?: boolean;
}

export interface GatewaySelection {
  compileModel?: {
    providerId: string;
    modelId: string;
  };
  chatModel?: {
    providerId: string;
    modelId: string;
  };
}
