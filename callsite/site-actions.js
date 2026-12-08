// Registers the call page's action with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; check_quote becomes the website_check_quote tool.
import { QuoteCheck } from "./quote-check.js";

export const registerActions = (actions) => actions.register(QuoteCheck.definition());
