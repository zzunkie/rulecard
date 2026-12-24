// Mounts the assistant in the Rulecard Desk page. Adapted from the agentify-website
// template (templates/site.js). The desk has no irreversible action, so it keeps the
// runtime's own confirmation dialog.

import { Desk } from "./desk.js";

export class AssistantMount {
  static GREETING = "Ask me about eligibility, deadlines or what to submit across these calls. I read your situation from the form, and you can add details it does not cover, such as your teammates' ages or where they live.";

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
      AssistantMount.keepSiteReplies(booted.engine, booted.trace);
      AssistantMount.answerWithoutModel(booted.trace);
      // Without a key, and without this site's own router, the chat cannot answer yet.
      // This is the same test as the runtime's "API key required" badge in runtime/ui.js.
      const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM
        && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      status.textContent = needsKey
        ? "Connect an AI provider or paste an API key in AI model settings below. The table above works without one."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the table above.";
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

  static async consent(info) {
    // A call added on the page is reached through a link slot, which the runtime names
    // by the slot. The card shows the call's title instead.
    const added = Desk.calls.find((c) => c.slot && c.slot === info.peerLabel);
    if (added) info = { ...info, peerLabel: added.title };
    // defaultConsent() adds the card at once. Name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  // Each call's site answers the assistant in this browser, and the chat shows only the
  // assistant's combined answer. Keep what each site replied and show it under that
  // answer, so a visitor can check each verdict against the site's own reply.
  static replies = [];

  static keepSiteReplies(engine, trace) {
    const registry = engine.registry;
    const set = registry.set.bind(registry);
    registry.set = (origin, name, session) => {
      const invoke = session.invoke.bind(session);
      session.invoke = async (request, options) => {
        const from = trace?.events.length || 0;
        const result = await invoke(request, options);
        // The site's own agents, from the runtime's trace: its front agent and the officers it asked.
        const host = new URL(session.base).host;
        const agents = [...new Set((trace?.events.slice(from) || [])
          .filter((e) => e.kind === "agent" && e.phase === "start" && e.displayAs === "llm_agent" && e.origin === host)
          .map((e) => e.agent))];
        AssistantMount.replies.push({
          base: session.base,
          asked: request?.user_message?.text || "",
          replied: typeof result === "string" ? result : result?.text || "",
          agents,
        });
        return result;
      };
      return set(origin, name, session);
    };
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs) return;
    new MutationObserver((records) => {
      for (const node of records.flatMap((r) => [...r.addedNodes])) {
        if (!(node instanceof HTMLElement) || !node.classList.contains("ns-msg")) continue;
        if (node.classList.contains("user") && !node.classList.contains("ns-steering-message")) {
          AssistantMount.replies = [];
        } else if (node.classList.contains("bot") && !node.matches(".ns-consent, .ns-turn-status, .ns-linker") && AssistantMount.replies.length) {
          node.append(AssistantMount.repliesElement(AssistantMount.replies));
          AssistantMount.replies = [];
        }
      }
    }).observe(msgs, { childList: true });
  }

  // When the model cannot answer (the free allowance is used up, say), the runtime shows the
  // error as the chat's reply. Add what the table works out in code under it.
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
        node.append(AssistantMount.tableAnswer());
      }
    }).observe(msgs, { childList: true });
  }

  static tableAnswer() {
    return AssistantMount.withoutModelElement(
      "Without an AI model, this page can still check whether you can enter each call, based on the answers in the form:",
      Desk.withoutModel().map(AssistantMount.verdictLine),
      "For anything else, open Sources and details in the table.",
    );
  }

  // "Yes, if you stay enrolled ...": a condition belongs to its verdict's sentence.
  static verdictLine({ title, verdict, reason }) {
    if (/^(If|With) /.test(reason)) return `${title}: ${verdict}, ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
    return `${title}: ${verdict}.${reason ? ` ${reason}` : ""}`;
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

  static repliesElement(replies) {
    const box = document.createElement("details");
    box.className = "site-replies";
    const summary = document.createElement("summary");
    summary.textContent = replies.length === 1 ? "What the call's site replied" : `What each of the ${replies.length} call sites replied`;
    box.append(summary);
    // In the table's order, not in the order the sites answered.
    const callOf = (reply) => Desk.calls.findIndex((c) => new URL(c.url).host === new URL(reply.base).host);
    const ordered = [...replies].sort((a, b) => (callOf(a) + 1 || Infinity) - (callOf(b) + 1 || Infinity));
    for (const reply of ordered) {
      const host = new URL(reply.base).host;
      const call = Desk.calls[callOf(reply)];
      const item = document.createElement("div");
      item.className = "site-reply";
      const head = document.createElement("p");
      head.className = "site-reply-head";
      const title = document.createElement("strong");
      title.textContent = call?.title || host;
      head.append(title, ` · ${host}`);
      const asked = document.createElement("p");
      asked.className = "site-reply-asked";
      asked.textContent = `Asked: “${reply.asked.trim()}”`;
      const text = document.createElement("p");
      text.className = "site-reply-text";
      // Markdown emphasis and code marks would show as raw characters in plain text.
      text.textContent = reply.replied.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`\n]+)`/g, "$1").trim();
      item.append(head, asked);
      if (reply.agents.length) {
        const agents = document.createElement("p");
        agents.className = "site-reply-agents";
        agents.textContent = `Agents that answered on this site: ${reply.agents.join(", ")}`;
        item.append(agents);
      }
      item.append(text);
      box.append(item);
    }
    return box;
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
