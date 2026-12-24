// Rulecard's publisher-funded model router (spec section 4, "Default inference").
//
// The browser runtime posts OpenAI-style chat completions here without a key, because
// the sites' agent-manifest.json mark this router with llm_router.publisher_funded. The
// router calls Claude Haiku 5.5 through the Anthropic SDK with the key in the
// ANTHROPIC_API_KEY environment variable, and streams the answer back in the format
// the runtime reads (runtime/llm.js).
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 16000;
const MAX_BODY_BYTES = 2_000_000;
const MAX_MESSAGES = 150;
const MAX_TOOLS = 40;

// The sites whose manifests name this router. EXTRA_ORIGINS (comma-separated) adds
// origins for a local test.
const SITE_ORIGINS = [
  "https://rulecard-desk.vercel.app",
  "https://rulecard-builder.vercel.app",
  "https://rulecard-lab.vercel.app",
  "https://rulecard-harborline.vercel.app",
  "https://rulecard-northfield.vercel.app",
  "https://rulecard-riverton.vercel.app",
  "https://rulecard-lantern.vercel.app",
  "https://rulecard-agenticweb.vercel.app",
  "https://rulecard-hackout.vercel.app",
  "https://rulecard-teensinai.vercel.app",
];

const OWN_KEY = "add your own API key in ⚙ AI model settings";
const USE_YOUR_KEY = `or ${OWN_KEY}`;

/**
 * Counts model calls per visitor and in total over a sliding window. The count lives
 * in one function instance; the workspace's monthly spend limit is the hard cap.
 */
export class RateLimiter {
  constructor({ windowMs, perClient, total }) {
    this.windowMs = windowMs;
    this.perClient = perClient;
    this.total = total;
    this.hits = new Map();
    this.all = [];
  }

  /**
   * :param client: The visitor's IP address.
   * :return: "client" or "total" when a limit is reached, else null (and the call counts).
   */
  check(client, now = Date.now()) {
    const since = now - this.windowMs;
    this.all = this.all.filter((t) => t > since);
    const mine = (this.hits.get(client) || []).filter((t) => t > since);
    if (mine.length >= this.perClient) return "client";
    if (this.all.length >= this.total) return "total";
    mine.push(now);
    this.all.push(now);
    this.hits.set(client, mine);
    if (this.hits.size > 10000) {
      for (const [key, times] of this.hits) if (!times.some((t) => t > since)) this.hits.delete(key);
    }
    return null;
  }
}

/**
 * Returns a content block in the shape the Messages API accepts back, or null for a
 * block this router does not pass on.
 */
function storedBlock(block) {
  if (!block || typeof block !== "object") return null;
  switch (block.type) {
    case "thinking":
      return typeof block.signature === "string" ? { type: "thinking", thinking: String(block.thinking ?? ""), signature: block.signature } : null;
    case "redacted_thinking":
      return typeof block.data === "string" ? { type: "redacted_thinking", data: block.data } : null;
    case "text":
      return block.text ? { type: "text", text: String(block.text) } : null;
    case "tool_use":
      return { type: "tool_use", id: String(block.id), name: String(block.name), input: block.input && typeof block.input === "object" ? block.input : {} };
    default:
      return null;
  }
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
  return content == null ? "" : String(content);
}

function parseArguments(raw) {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : { value };
  } catch {
    return { request: String(raw) };
  }
}

/**
 * An assistant turn with tool calls. This router attaches the turn's Claude content
 * (with its thinking blocks) to the first tool call as extra_content, which the
 * runtime sends back unchanged, so thinking is passed back with the tool results.
 */
function assistantBlocks(message) {
  const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const stored = calls[0]?.extra_content?.anthropic?.content;
  if (Array.isArray(stored)) {
    const blocks = stored.map(storedBlock).filter(Boolean);
    const ids = blocks.filter((b) => b.type === "tool_use").map((b) => b.id).sort().join(" ");
    if (ids === calls.map((c) => String(c.id)).sort().join(" ")) return blocks;
  }
  const blocks = [];
  const text = textOf(message.content);
  if (text) blocks.push({ type: "text", text });
  for (const call of calls) {
    blocks.push({ type: "tool_use", id: String(call.id), name: String(call.function?.name || ""), input: parseArguments(call.function?.arguments) });
  }
  return blocks;
}

/**
 * Turns an OpenAI-style chat completion request into Messages API parameters.
 *
 * :param body: The parsed request body.
 * :return: The parameters for client.messages.stream().
 */
export function toClaudeRequest(body) {
  const system = [];
  const messages = [];
  const push = (role, blocks) => {
    if (!blocks.length) return;
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const message of body.messages) {
    if (message.role === "system" || message.role === "developer") {
      const text = textOf(message.content);
      if (text) system.push(text);
    } else if (message.role === "user") {
      const text = textOf(message.content);
      if (text) push("user", [{ type: "text", text }]);
    } else if (message.role === "assistant") {
      const blocks = Array.isArray(message.tool_calls) && message.tool_calls.length
        ? assistantBlocks(message)
        : (textOf(message.content) ? [{ type: "text", text: textOf(message.content) }] : []);
      push("assistant", blocks);
    } else if (message.role === "tool") {
      push("user", [{ type: "tool_result", tool_use_id: String(message.tool_call_id), content: textOf(message.content) || "(no output)" }]);
    }
  }
  if (messages[0]?.role === "assistant") messages.unshift({ role: "user", content: [{ type: "text", text: "Hello." }] });
  const params = {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "medium" },
    cache_control: { type: "ephemeral" },
    messages,
  };
  if (system.length) params.system = system.join("\n\n");
  const tools = (body.tools || []).filter((t) => t?.function?.name);
  if (tools.length) {
    params.tools = tools.map((t) => {
      const schema = t.function.parameters && typeof t.function.parameters === "object" ? t.function.parameters : {};
      return {
        name: t.function.name,
        description: t.function.description || "",
        input_schema: { ...schema, type: "object", properties: schema.properties || {} },
      };
    });
    const choice = body.tool_choice;
    if (choice === "none") params.tool_choice = { type: "none" };
    else if (choice === "required") params.tool_choice = { type: "any" };
    else if (choice?.type === "function" && choice.function?.name) params.tool_choice = { type: "tool", name: choice.function.name };
    else params.tool_choice = { type: "auto" };
  }
  return params;
}

const FINISH = { end_turn: "stop", stop_sequence: "stop", tool_use: "tool_calls", max_tokens: "length", refusal: "content_filter", pause_turn: "stop" };

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function plain(status, message, headers = {}) {
  return new Response(message, { status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}

/** A message for the visitor, in plain text so the runtime shows it as written. */
function apiErrorResponse(err, headers) {
  if (err instanceof Anthropic.RateLimitError || err?.status === 529) {
    return plain(429, `The AI model is busy right now. Try again in a minute, ${USE_YOUR_KEY}.`, headers);
  }
  const detail = String(err?.message || "");
  // Before the allowance check: a request over the context limit is not a used-up allowance.
  if (err instanceof Anthropic.BadRequestError && /too long|context (limit|window)/i.test(detail)) {
    return plain(413, "The request is too long for this site's AI model. Start a new chat, or ask a shorter question.", headers);
  }
  if (err?.status === 402 || err?.type === "billing_error" || (err instanceof Anthropic.BadRequestError && /credit balance|billing|usage limit|spend/i.test(detail))) {
    return plain(402, `This site's free AI allowance is used up. To keep asking, ${OWN_KEY}.`, headers);
  }
  // The site's own key is missing, expired or turned off, so trying again does not help.
  if (err?.status === 401 || err?.status === 403 || /authentication method|api key/i.test(detail)) {
    return plain(503, `This site's free AI model is not available right now. To keep asking, ${OWN_KEY}.`, headers);
  }
  if (err instanceof Anthropic.BadRequestError) {
    return plain(400, "This site's AI model could not read the request.", headers);
  }
  if (err instanceof Anthropic.APIError && err.status) {
    return plain(502, `This site's AI model could not answer (HTTP ${err.status}). Try again, ${USE_YOUR_KEY}.`, headers);
  }
  return plain(502, `This site's AI model could not be reached. Try again, ${USE_YOUR_KEY}.`, headers);
}

export class Router {
  constructor({ client, limiter, origins } = {}) {
    this.client = client || null; // made on the first request, so a setup error reaches the visitor as a message
    this.limiter = limiter || new RateLimiter({ windowMs: 10 * 60 * 1000, perClient: 150, total: 1500 });
    const extra = (process.env.EXTRA_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    this.origins = new Set(origins || [...SITE_ORIGINS, ...extra]);
  }

  options(request) {
    const origin = request.headers.get("Origin") || "";
    if (!this.origins.has(origin)) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  async post(request) {
    const origin = request.headers.get("Origin") || "";
    if (!this.origins.has(origin)) return plain(403, "This router answers only Rulecard's own sites.");
    const headers = corsHeaders(origin);
    // An error that escaped here would become the host's own HTTP 500 page without CORS
    // headers, which the visitor's browser reports only as a failed connection.
    try {
      return await this.#answer(request, headers);
    } catch (err) {
      return apiErrorResponse(err, headers);
    }
  }

  async #answer(request, headers) {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return plain(413, "The request is too long for this site's AI model. Start a new chat, or ask a shorter question.", headers);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return plain(400, "This site's AI model could not read the request.", headers);
    }
    if (!Array.isArray(body?.messages) || !body.messages.length || body.messages.length > MAX_MESSAGES || body.messages.some((m) => !m || typeof m !== "object") || (body.tools && (!Array.isArray(body.tools) || body.tools.length > MAX_TOOLS))) {
      return plain(400, "This site's AI model could not read the request.", headers);
    }

    const client = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
    const limited = this.limiter.check(client);
    if (limited === "client") return plain(429, `You have asked this site's free AI model many times in the last few minutes. Wait a few minutes, ${USE_YOUR_KEY}.`, headers);
    if (limited === "total") return plain(429, `This site's free AI model is busy. Try again in a few minutes, ${USE_YOUR_KEY}.`, headers);

    const params = toClaudeRequest(body);
    this.client ||= new Anthropic();
    const stream = this.client.messages.stream(params, { signal: request.signal });
    // The iterator below receives any error; this listener keeps an unread one from
    // becoming an unhandled rejection.
    stream.on("error", () => {});
    const events = stream[Symbol.asyncIterator]();
    let first;
    try {
      first = await events.next();
    } catch (err) {
      return apiErrorResponse(err, headers);
    }
    return new Response(this.#sse(stream, events, first), {
      status: 200,
      headers: { ...headers, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
    });
  }

  #sse(stream, events, first) {
    const id = `chatcmpl-${Date.now().toString(36)}`;
    const created = Math.floor(Date.now() / 1000);
    const encoder = new TextEncoder();
    return new ReadableStream({
      async start(controller) {
        const send = (delta, extra = {}) => controller.enqueue(encoder.encode(`data: ${JSON.stringify({
          id, object: "chat.completion.chunk", created, model: MODEL,
          choices: [{ index: 0, delta, finish_reason: extra.finish_reason ?? null }],
          ...(extra.usage ? { usage: extra.usage } : {}),
        })}\n\n`));
        const toolSlots = new Map();
        let wroteText = false;
        try {
          for (let step = first; !step.done; step = await events.next()) {
            const event = step.value;
            if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
              const slot = toolSlots.size;
              toolSlots.set(event.index, slot);
              send({ tool_calls: [{ index: slot, id: event.content_block.id, type: "function", function: { name: event.content_block.name, arguments: "" } }] });
            } else if (event.type === "content_block_delta") {
              if (event.delta.type === "text_delta" && event.delta.text) {
                wroteText = true;
                send({ content: event.delta.text });
              } else if (event.delta.type === "input_json_delta" && toolSlots.has(event.index) && event.delta.partial_json) {
                send({ tool_calls: [{ index: toolSlots.get(event.index), function: { arguments: event.delta.partial_json } }] });
              }
            }
          }
          const final = await stream.finalMessage();
          const content = final.content.map(storedBlock).filter(Boolean);
          if (toolSlots.size && content.some((b) => b.type === "thinking" || b.type === "redacted_thinking")) {
            send({ tool_calls: [{ index: 0, extra_content: { anthropic: { content } } }] });
          }
          if (final.stop_reason === "refusal" && !wroteText) send({ content: "The model declined to answer this request." });
          const u = final.usage || {};
          const prompt = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
          send({}, {
            finish_reason: FINISH[final.stop_reason] || "stop",
            usage: { prompt_tokens: prompt, completion_tokens: u.output_tokens || 0, total_tokens: prompt + (u.output_tokens || 0) },
          });
        } catch (err) {
          if (!(err?.name === "AbortError" || err instanceof Anthropic.APIUserAbortError)) {
            send({ content: wroteText ? "\n\n(The answer was cut off. Try again.)" : `This site's AI model stopped before answering. Try again, ${USE_YOUR_KEY}.` }, { finish_reason: "stop" });
          }
        }
        try {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch {
          // The visitor's browser has already gone.
        }
      },
    });
  }
}
