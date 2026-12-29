import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

/**
 * AI is OFF by default: scans use the free rules in rules.ts.
 *
 * To turn it on, set SCAN_GEMINI_KEY to your own Google key. The name is
 * deliberately not GEMINI_API_KEY, because Netlify fills that one in itself and
 * would charge scans to the account's shared credits.
 */
export function aiEnabled(): boolean {
  return Boolean(process.env.SCAN_GEMINI_KEY);
}

export function extractionModel(): LanguageModel {
  return createGoogleGenerativeAI({
    apiKey: process.env.SCAN_GEMINI_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta",
  })(process.env.AI_MODEL ?? "gemini-3.8-flash");
}
