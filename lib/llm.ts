// One place that asks a language model for JSON that fits a schema. It works
// with Claude, Gemini or OpenAI, whichever keys are set in the environment:
//   ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY
// AI_PROVIDER (claude | gemini | openai) picks the first one to try; the others
// are tried in turn when a provider is down or over its limits.
// GEMINI_MODEL and OPENAI_MODEL choose those providers' models.
import Anthropic from "@anthropic-ai/sdk";
import { Failure } from "./domain.ts";
import { secret } from "./secrets.ts";

export type Provider = "claude" | "gemini" | "openai";
const claudeModel = "claude-opus-5-5";
const keys: Record<Provider, string> = {
  claude: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
};

export function providers(): Provider[] {
  const ready = (Object.keys(keys) as Provider[]).filter(
    (p) => secret(keys[p]),
  );
  const first = secret("AI_PROVIDER") as Provider;
  return ready.includes(first)
    ? [first, ...ready.filter((p) => p !== first)]
    : ready;
}
export const aiReady = () => providers().length > 0;

export type Ask = {
  system: string;
  text: string;
  schema: any;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  // A PDF the model reads with the request.
  pdf?: Buffer;
  // Messages for the two ways an answer can fail.
  tooLong?: string;
};

// Errors worth trying the next provider for: the service is down, busy or
// the key does not work. A refusal or a too-long answer is not retried.
class Retry extends Error {}

export async function askJSON(a: Ask): Promise<any> {
  const list = providers();
  if (!list.length)
    throw new Failure("The AI assistant is not set up yet.", 503);
  let last: unknown;
  for (const p of list) {
    try {
      const text =
        p === "claude"
          ? await claude(a)
          : p === "gemini"
            ? await gemini(a)
            : await openai(a);
      try {
        return JSON.parse(text);
      } catch {
        throw new Retry("unreadable");
      }
    } catch (e) {
      if (!(e instanceof Retry) && !isTransient(e)) throw e;
      console.error(
        "AI provider failed",
        p,
        e instanceof Error ? e.message : "",
      );
      last = e;
    }
  }
  throw last instanceof Failure
    ? last
    : new Failure("The AI service is busy. Try again in a minute.", 503);
}

function isTransient(e: unknown) {
  return (
    e instanceof Anthropic.APIConnectionError ||
    e instanceof Anthropic.RateLimitError ||
    e instanceof Anthropic.AuthenticationError ||
    e instanceof Anthropic.PermissionDeniedError ||
    e instanceof Anthropic.InternalServerError ||
    (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500)
  );
}
const declined = () =>
  new Failure(
    "The assistant declined this request. Rephrase it and try again.",
    422,
  );
const tooLong = (a: Ask) =>
  new Failure(a.tooLong || "The answer was too long. Ask for less.", 422);

async function claude(a: Ask) {
  const client = new Anthropic({ apiKey: secret("ANTHROPIC_API_KEY") });
  const content: any[] = [];
  if (a.pdf)
    content.push({
      type: "document",
      source: {
        type: "base64",
        media_type: "application/pdf",
        data: a.pdf.toString("base64"),
      },
    });
  content.push({ type: "text", text: a.text });
  const stream = client.beta.messages.stream({
    model: claudeModel,
    max_tokens: a.maxTokens || 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: a.system,
    messages: [{ role: "user", content }],
    output_config: {
      effort: a.effort || "medium",
      format: { type: "json_schema", schema: a.schema },
    },
  } as any);
  const r = await stream.finalMessage();
  if (r.stop_reason === "refusal") throw declined();
  if (r.stop_reason === "max_tokens") throw tooLong(a);
  return r.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
}

async function post(url: string, headers: Record<string, string>, body: any) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(280000),
    });
  } catch {
    throw new Retry("network");
  }
  const json: any = await res.json().catch(() => ({}));
  if (
    res.status === 429 ||
    res.status === 401 ||
    res.status === 403 ||
    res.status >= 500
  )
    throw new Retry("status " + res.status);
  if (!res.ok) throw new Retry("status " + res.status);
  return json;
}

// Gemini reads a subset of JSON Schema; drop the keywords it may not accept.
function plain(s: any): any {
  if (Array.isArray(s)) return s.map(plain);
  if (!s || typeof s !== "object") return s;
  const out: any = {};
  for (const [k, v] of Object.entries(s))
    if (k !== "additionalProperties") out[k] = plain(v);
  return out;
}

async function gemini(a: Ask) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const parts: any[] = [];
  if (a.pdf)
    parts.push({
      inline_data: {
        mime_type: "application/pdf",
        data: a.pdf.toString("base64"),
      },
    });
  parts.push({ text: a.text });
  const r = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": secret("GEMINI_API_KEY")! },
    {
      system_instruction: { parts: [{ text: a.system }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: plain(a.schema),
        maxOutputTokens: Math.max(a.maxTokens || 16000, 16000),
      },
    },
  );
  if (r?.promptFeedback?.blockReason) throw declined();
  const c = r?.candidates?.[0];
  if (c?.finishReason === "SAFETY" || c?.finishReason === "PROHIBITED_CONTENT")
    throw declined();
  if (c?.finishReason === "MAX_TOKENS") throw tooLong(a);
  return (c?.content?.parts || []).map((p: any) => p.text || "").join("");
}

async function openai(a: Ask) {
  const model = process.env.OPENAI_MODEL || "gpt-5-mini";
  const content: any[] = [];
  if (a.pdf)
    content.push({
      type: "input_file",
      filename: "source.pdf",
      file_data: "data:application/pdf;base64," + a.pdf.toString("base64"),
    });
  content.push({ type: "input_text", text: a.text });
  const r = await post(
    "https://api.openai.com/v1/responses",
    { authorization: "Bearer " + secret("OPENAI_API_KEY") },
    {
      model,
      instructions: a.system,
      input: [{ role: "user", content }],
      max_output_tokens: Math.max(a.maxTokens || 16000, 16000),
      text: {
        format: {
          type: "json_schema",
          name: "answer",
          strict: true,
          schema: a.schema,
        },
      },
    },
  );
  if (r?.status === "incomplete") {
    if (r?.incomplete_details?.reason === "content_filter") throw declined();
    throw tooLong(a);
  }
  let text = "";
  for (const item of r?.output || [])
    for (const c of item?.content || []) {
      if (c?.type === "refusal") throw declined();
      if (c?.type === "output_text") text += c.text || "";
    }
  return text;
}
