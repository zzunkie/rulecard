// Registers the Rulecard Desk's read actions with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// get_situation returns what the visitor entered in "Your situation", so the assistant
// does not ask for it again.

import { Desk } from "./desk.js";
import { wallClock } from "./lib/time.js";
import { entryStatus } from "./lib/eligibility.js";
import { majorityAge, MAJORITY_SOURCE } from "./lib/majority.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getCallsAction());
    actions.register(SiteActions.getSituationAction());
    actions.register(SiteActions.localTimeAction());
  }

  static getCallsAction() {
    return {
      name: "get_calls",
      description: "Read the calls listed on this page: each call's title, organizer, who made its Rulecard, Rulecard tool name, official page, official dates and entry_status, which says whether the call is open today, closed, or closed to new registrations. Call it before asking a Rulecard, to know which tool belongs to which call.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.getCalls,
    };
  }

  static getCalls() {
    return {
      calls: Desk.calls.map((call) => {
        const card = call.data?.card;
        return {
          title: card?.call.title || call.title,
          organizer: card?.call.organizer || null,
          rulecard_by: card ? Desk.publisher(call).by : null,
          rulecard_tool: call.slot || call.url.split("/").pop(),
          rulecard_url: call.url,
          official_page: call.data?.official || null,
          read_on_page: call.status === "ready",
          dates: (card?.deadlines || []).map((d) => ({ label: d.label || d.id, at: d.at, time_zone: d.tz })),
          entry_status: card ? (({ state, text }) => ({ state, note: text }))(entryStatus(card)) : null,
        };
      }),
    };
  }

  static getSituationAction() {
    return {
      name: "get_situation",
      description: "Read what the visitor entered in Your situation on this page: country, region, date of birth, student status, team size, whether the project is new, and whether they are linked to an organizer or sponsor. Missing fields were left empty. age_of_majority gives the age of majority where the visitor lives, from Wikipedia's list, when that list has one for their country.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.getSituation,
    };
  }

  static getSituation() {
    const profile = { ...Desk.profile };
    const m = profile.country ? majorityAge(profile.country, profile.subregion) : null;
    const where = m?.region || (profile.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(profile.country) : null);
    const age_of_majority = !m ? null : m.age != null
      ? { age: m.age, where, source: MAJORITY_SOURCE }
      : { age: m.countryAge, where, except: m.exceptions, source: MAJORITY_SOURCE };
    return { situation: profile, age_of_majority, today: new Date().toISOString().slice(0, 10) };
  }

  static localTimeAction() {
    return {
      name: "local_time",
      description: "Convert an ISO 8601 date and time with a UTC offset, such as 2027-02-01T17:00:00-05:00, into the visitor's own time zone. Use it for every time you give the visitor in their time.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: { at: { type: "string", description: "ISO 8601 date and time with its UTC offset, as the Rulecard gives it." } },
        required: ["at"],
        additionalProperties: false,
      },
      execute: SiteActions.localTime,
    };
  }

  static localTime({ at }) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(String(at || ""))) {
      return { ok: false, reason: "Give the time as ISO 8601 with its UTC offset, such as 2027-02-01T17:00:00-05:00.", field: "at" };
    }
    const zone = Desk.zone();
    return { ok: true, local: wallClock(at, zone), time_zone: zone };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
