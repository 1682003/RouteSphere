import { env } from "../config/env.js";
import { MockAIProvider } from "./mock.provider.js";
import { OpenAIProvider } from "./openai.provider.js";

export function createAIProvider() {
  if (env.AI_PROVIDER === "openai") {
    return new OpenAIProvider({
      apiKey: env.AI_API_KEY,
      baseUrl: env.AI_BASE_URL,
      model: env.AI_MODEL,
      timeoutMs: env.AI_TIMEOUT_MS
    });
  }

  return new MockAIProvider();
}
