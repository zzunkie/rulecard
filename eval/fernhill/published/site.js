// Mounts the rules desk on a call's official page. Adapted from the agentify-website
// template (templates/site.js). The page has only a read action (check_quote), so it keeps the
// runtime's own confirmation dialog.

export class AssistantMount {
  static GREETING = "I answer questions about this call from the documents on this page and quote the exact sentences.";

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.answerWithoutModel(booted.trace);
      // Without a key, and without this site's own router, the chat cannot answer yet.
      // This is the same test as the runtime's "API key required" badge in runtime/ui.js.
      const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM
        && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      status.textContent = needsKey
        ? "Connect an AI provider or paste an API key in AI model settings below to ask questions."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still read the documents on this page.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  // When the model cannot answer (the free allowance is used up, say), the runtime shows the
  // error as the chat's reply. Add what this call's Rulecard says under it.
  static modelFailed = false;

  static answerWithoutModel(trace) {
    trace?.addEventListener("event", ({ detail: ev }) => {
      if (ev.kind === "model_call" && ev.phase === "end" && ev.status !== "steered") AssistantMount.modelFailed = ev.status === "error";
    });
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs) return;
    new MutationObserver((records) => {
      for (const node of records.flatMap((r) => [...r.addedNodes])) {
        if (!(node instanceof HTMLElement) || !node.matches(".ns-msg.bot") || node.matches(".ns-consent, .ns-turn-status, .ns-linker")) continue;
        if (!AssistantMount.modelFailed) continue;
        AssistantMount.modelFailed = false;
        AssistantMount.cardAnswer().then((box) => node.append(box)).catch((error) => console.error("The Rulecard could not be read", error));
      }
    }).observe(msgs, { childList: true });
  }

  static async cardAnswer() {
    const response = await fetch(new URL("rulecard.json", import.meta.url).href);
    if (!response.ok) throw new Error(`rulecard.json: HTTP ${response.status}`);
    return AssistantMount.withoutModelElement(
      "Without an AI model, this page can still show what this call's Rulecard says:",
      AssistantMount.cardLines(await response.json()),
      "The documents on this page have the rest. To ask again, add your own key in AI model settings.",
    );
  }

  static cardLines(card) {
    const when = (d) => new Intl.DateTimeFormat("en-US", { timeZone: d.tz, year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(d.at));
    return [
      ...(card.deadlines || []).map((d) => `${d.label || d.id}: ${when(d)}`),
      ...(card.submission || []).filter((i) => i.level === "must").map((i) => `Required: ${i.label || i.detail}`),
      ...(card.conflicts || []).map((c) => (c.status === "open" ? `Not settled by the documents: ${c.item}` : `${c.item}: ${c.resolution}`)),
    ];
  }

  static withoutModelElement(heading, lines, note) {
    const box = document.createElement("div");
    box.className = "without-model";
    const head = document.createElement("p");
    head.textContent = heading;
    const list = document.createElement("ul");
    for (const line of lines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    const foot = document.createElement("p");
    foot.textContent = note;
    box.append(head, list, foot);
    return box;
  }

  static async consent(info) {
    // defaultConsent() adds the card at once. Name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
