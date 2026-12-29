import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGateway, type LanguageModel } from "ai";

/**
 * Picks the model at call time, so a missing key only affects scans and never
 * stops the site from loading.
 *
 * - AI_GATEWAY_API_KEY set: the original Vercel-compatible gateway.
 * - Otherwise Google Gemini. On Netlify, AI Gateway injects GEMINI_API_KEY and
 *   GOOGLE_GEMINI_BASE_URL. Setting your own GEMINI_API_KEY takes priority.
 */
export function extractionModel(): LanguageModel {
  if (process.env.AI_GATEWAY_API_KEY) {
    return createGateway({
      baseURL: process.env.AI_GATEWAY_BASE_URL,
      apiKey: process.env.AI_GATEWAY_API_KEY,
    })(process.env.AI_MODEL ?? "google/gemini-3-flash");
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("No AI key available. Turn on Netlify AI features or set GEMINI_API_KEY.");
  }
  const base = (
    process.env.GOOGLE_GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com"
  ).replace(/\/+$/, "");
  return createGoogleGenerativeAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: /\/v1(beta)?$/.test(base) ? base : `${base}/v1beta`,
  })(process.env.AI_MODEL ?? "gemini-3.8-flash");
}
