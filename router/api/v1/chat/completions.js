// Vercel function at /api/v1/chat/completions. The sites' manifests set
// llm_router.base_url to https://rulecard-llm.vercel.app/api/v1.
import { Router } from "../../../lib/router.js";

const router = new Router();

export function OPTIONS(request) {
  return router.options(request);
}

export function POST(request) {
  return router.post(request);
}
