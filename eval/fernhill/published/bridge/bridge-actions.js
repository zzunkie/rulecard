// The read this call's site shares with other agent sites through its action bridge
// (bridge/bridge-actions.js on the site). It checks quotes against the call's public
// documents only, so every site may call it.
import { QuoteCheck } from "../quote-check.js";

export const registerActions = (actions) => actions.register(QuoteCheck.definition({ availability: "bridge", callerOrigins: ["*"] }));
