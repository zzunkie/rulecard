// Checks a sentence an agent wants to quote against the call's documents, as published
// next to the page (rulecard.json and the files it lists). The page's own action and the
// action bridge both use it, so a partner site's agent gets the same check.

/**
 * Normalize text for comparison: markdown links and emphasis removed, typographic quotes
 * made plain, whitespace collapsed and case folded.
 *
 * :param text: Document or quote text.
 * :return: The normalized text.
 */
function normalize(text) {
  return String(text)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]/g, "")
    .replace(/^\s*(#+|>|[-+]|\d+\.)\s+/gm, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Split a document into lines and sentences, each kept as written and normalized.
 *
 * :param text: Document text in markdown.
 * :return: A list of {text, norm}.
 */
function sentences(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?;:])\s+(?=[A-Z("“])/))
    .map((s) => s.replace(/^\s*(#+|>|[-+*]|\d+\.)\s+/, "").replace(/\*\*/g, "").trim())
    .filter((s) => s.length > 2)
    .map((s) => ({ text: s, norm: normalize(s) }));
}

export class QuoteCheck {
  static base = new URL("./", import.meta.url);
  static loading = null;

  /**
   * Load the card and its documents once.
   *
   * :return: A promise of [{id, title, norm, sentences}].
   */
  static load() {
    QuoteCheck.loading ||= (async () => {
      const card = await (await fetch(new URL("rulecard.json", QuoteCheck.base))).json();
      return Promise.all(card.documents.map(async (d) => {
        const text = await (await fetch(new URL(d.file, QuoteCheck.base))).text();
        return { id: d.id, title: d.title, norm: normalize(text), sentences: sentences(text) };
      }));
    })();
    QuoteCheck.loading.catch(() => { QuoteCheck.loading = null; });
    return QuoteCheck.loading;
  }

  /**
   * The action definition, shared by the page and the bridge.
   *
   * :param policy: Extra policy fields, such as availability and callerOrigins.
   * :return: The action definition.
   */
  static definition(policy = {}) {
    return {
      name: "check_quote",
      description: "Check that a sentence you want to quote appears word for word in this call's documents. Mark a gap inside the quote with ... ; any other change, such as a word added in brackets, does not match. Returns the document and the full sentence when it matches, or the closest sentences when it does not. Changes nothing.",
      effect: "read",
      ...policy,
      inputSchema: {
        type: "object",
        properties: {
          quote: { type: "string", description: "The exact text you want to quote, without the surrounding quotation marks." },
          document: { type: "string", description: "Optional: the document id you think it comes from." },
        },
        required: ["quote"],
        additionalProperties: false,
      },
      execute: QuoteCheck.check,
    };
  }

  /**
   * Check one quote.
   *
   * :param input: {quote, document}.
   * :return: A promise of {ok, matches, document, title, sentence} or {ok, matches: false, closest}.
   */
  static async check({ quote, document } = {}) {
    const parts = String(quote || "").split(/\.\.\.|…/).map(normalize).filter((p) => p.length > 0);
    if (!parts.length) return { ok: false, reason: "Give the text you want to quote.", field: "quote" };
    const docs = await QuoteCheck.load();
    const order = document ? [...docs.filter((d) => d.id === document), ...docs.filter((d) => d.id !== document)] : docs;
    for (const d of order) {
      if (parts.every((p) => d.norm.includes(p))) {
        const sentence = d.sentences.find((s) => s.norm.includes(parts[0]))?.text || null;
        return { ok: true, matches: true, document: d.id, title: d.title, sentence };
      }
    }
    // No document holds every part: suggest the sentences that share the most words.
    const words = new Set(parts.join(" ").split(/\W+/).filter((w) => w.length > 3));
    const closest = docs
      .flatMap((d) => d.sentences.map((s) => ({ document: d.id, sentence: s.text, score: s.norm.split(/\W+/).filter((w) => words.has(w)).length })))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ document: id, sentence }) => ({ document: id, sentence }));
    return { ok: true, matches: false, closest };
  }
}
