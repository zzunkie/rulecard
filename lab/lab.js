// Each check button puts its request in the chat and sends it.
const ASKS = [
  "Invalid network: ask the broken call's Rulecard when it closes.",
  "Composition cycle: ask Loop A when it closes.",
  "Over budget: ask Harborline, Northfield, Riverton, Lantern and the Lantern copy when they close.",
  "Denied origin: ask the denied call when it closes.",
];
document.querySelectorAll("[data-ask]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send) return;
    input.value = ASKS[Number(button.dataset.ask)];
    send.click();
    document.querySelector("#assistant").scrollIntoView({ behavior: "smooth", block: "start" });
  });
});
