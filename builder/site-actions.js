// Registers the Rulecard Builder's actions with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.

import { Builder } from "./builder.js";
import { DRAFT_SCHEMA } from "./lib/draft.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDocumentsAction());
    actions.register(SiteActions.saveDraftAction());
  }

  static getDocumentsAction() {
    return {
      name: "get_documents",
      description: "Read the call documents the organizer pasted on this page: each document's id, title and full text. Call it before drafting, and again when the organizer says they changed a document.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ documents: Builder.documents() }),
    };
  }

  static saveDraftAction() {
    return {
      name: "save_draft",
      description: "Save the draft Rulecard for the documents on this page. The page checks every quote word for word against the documents, every time zone and every country code. If it returns ok false, nothing was saved: fix each listed problem and save again. Saving again replaces the earlier draft.",
      effect: "write",
      inputSchema: DRAFT_SCHEMA,
      execute: (draft) => Builder.saveDraft(draft),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
