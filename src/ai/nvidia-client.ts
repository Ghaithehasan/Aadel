import { z } from "zod";

export const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
export const NVIDIA_MODEL = "thinkingmachines/inkling-2-mini";
/** The model needs about 80 to 140 seconds. No student waits for this: see RESPONSE_LIMIT_MS in insights.service.ts. */
export const AI_TIMEOUT_MS = 180_000;

/** The message is safe to log: it never contains the key, the prompt or the provider's text. */
export class AiError extends Error {}

const completion = z.object({
  choices: z.array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) })).min(1),
});

export interface AiClient {
  complete(prompt: string): Promise<string>;
}

export function createNvidiaClient(apiKey: string | undefined, options: { url?: string; timeoutMs?: number } = {}): AiClient {
  const { url = NVIDIA_URL, timeoutMs = AI_TIMEOUT_MS } = options;

  return {
    async complete(prompt) {
      if (!apiKey) throw new AiError("no API key");
      const signal = AbortSignal.timeout(timeoutMs); // Covers the connection and the whole body.
      let status: number;
      let body: string;
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            model: NVIDIA_MODEL,
            messages: [{ role: "user", content: prompt }],
            temperature: 0.3,
            top_p: 1,
            max_tokens: 6144, // Includes the model's reasoning, which alone can use more than 1024.
            stream: false,
            reasoning_effort: "high",
          }),
          signal,
        });
        status = response.status;
        body = await response.text();
      } catch {
        // The original error is dropped on purpose: for a malformed key it quotes the Authorization header.
        throw new AiError(signal.aborted ? "timeout" : "network failure");
      }
      if (status === 401 || status === 403) throw new AiError("API key refused");
      if (status === 429) throw new AiError("provider rate limit");
      if (status !== 200) throw new AiError(`provider status ${status}`);

      const choice = completion.safeParse(parseJson(body)).data?.choices[0];
      if (!choice?.message.content) throw new AiError("invalid response: no text");
      if (choice.finish_reason === "length") throw new AiError("invalid response: cut off");
      return choice.message.content;
    },
  };
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
