// Paste into the browser console of the local builder (http://127.0.0.1:8105/) with an AI
// key connected. It drafts each item from serve.py in turn through the page's own button,
// records every save attempt and posts the result back. Waits use a worker's timer, which
// a background tab does not slow down.
(async () => {
  const worker = new Worker(URL.createObjectURL(new Blob(["onmessage = (e) => setTimeout(() => postMessage(e.data), e.data.ms);"], { type: "text/javascript" })));
  let seq = 0;
  const waiting = new Map();
  worker.onmessage = (e) => { waiting.get(e.data.id)?.(); waiting.delete(e.data.id); };
  const sleep = (ms) => new Promise((r) => { const id = ++seq; waiting.set(id, r); worker.postMessage({ id, ms }); });
  const server = "http://127.0.0.1:8197";
  const m = await import("/builder.js");
  const items = await (await fetch(`${server}/items.json`)).json();
  const busy = () => [...document.querySelectorAll("textarea, input")].some((e) => (e.placeholder || "").startsWith("Add guidance"));
  const original = m.Builder.saveDraft.__original || m.Builder.saveDraft;
  let saves = [];
  m.Builder.saveDraft = function (draft) {
    const result = original.call(m.Builder, draft);
    saves.push({ ok: result.ok, problems: result.problems || [] });
    return result;
  };
  m.Builder.saveDraft.__original = original;
  for (const it of items) {
    if ((await fetch(`${server}/has/${it.id}`)).status === 200) continue;
    saves = [];
    m.Builder.draft = null;
    m.Builder.docs = it.documents.map((d) => ({ id: "", title: d.title, text: d.text }));
    m.Builder.saveDocs();
    m.Builder.renderDocs();
    document.querySelector("#slug").value = "";
    [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "New chat" && !b.disabled)?.click();
    await sleep(800);
    const t0 = Date.now();
    document.querySelector("#ask-draft").click();
    while (Date.now() - t0 < 30000 && !busy()) await sleep(300);
    let idle = null;
    while (Date.now() - t0 < 420000) {
      if (busy()) idle = null;
      else if ((idle ??= Date.now()) && Date.now() - idle > 4000) break;
      await sleep(500);
    }
    const text = document.body.innerText;
    const i = text.lastIndexOf("Read the documents on this page");
    const j = text.indexOf("AGENTS WORKING FOR YOU", i);
    const result = { id: it.id, draft: m.Builder.draft, docs: m.Builder.documents().map((d) => ({ id: d.id, title: d.title })), saves, chat: text.slice(i, j > i ? j : i + 6000), ms: Date.now() - t0, finished: !busy() };
    await fetch(`${server}/result/${it.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result) });
  }
  console.log("done");
})();
