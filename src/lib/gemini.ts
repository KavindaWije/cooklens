// All AI calls go through this file, so switching provider or model later
// means changing only this file (and GEMINI_MODEL in .env.local).

import { ApiError, GoogleGenAI, ThinkingLevel, type ThinkingConfig } from "@google/genai";

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
/** Model for reading photos. Set GEMINI_VISION_MODEL to use a stronger one just for photos. */
export const VISION_MODEL = process.env.GEMINI_VISION_MODEL || MODEL;

let client: GoogleGenAI | null = null;

export class ConfigError extends Error {}

export function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ConfigError("GEMINI_API_KEY is not set. Add it to .env.local and restart the server.");
  }
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

/** Keep thinking short: these tasks are simple and speed matters. */
export function fastThinking(): ThinkingConfig {
  // Gemini 2.x models use a token budget; Gemini 3.x uses a level.
  if (/^gemini-2\./.test(MODEL)) return { thinkingBudget: 0 };
  return { thinkingLevel: ThinkingLevel.LOW };
}

/** A little more thinking for photos: telling similar foods apart needs a closer look. */
export function visionThinking(): ThinkingConfig {
  if (/^gemini-2\./.test(VISION_MODEL)) return { thinkingBudget: 1024 };
  return { thinkingLevel: ThinkingLevel.MEDIUM };
}

/** Turn any error into a status code and a message safe to show users. */
export function toUserError(err: unknown): { status: number; message: string } {
  if (err instanceof ConfigError) return { status: 500, message: err.message };
  if (err instanceof ApiError) {
    // Server log only: Google's full message explains quota/model problems.
    console.error(`[gemini ${err.status}] model=${MODEL}: ${err.message.slice(0, 800)}`);
    if (err.status === 429) {
      return { status: 429, message: "The AI is busy right now (rate limit reached). Please wait a minute and try again." };
    }
    if (err.status === 400 && /api key/i.test(err.message)) {
      return { status: 500, message: "The Gemini API key is invalid. Check GEMINI_API_KEY in .env.local." };
    }
    if (err.status === 401 || err.status === 403) {
      return { status: 500, message: "The Gemini API key was rejected. Check GEMINI_API_KEY in .env.local." };
    }
    if (err.status === 404) {
      return { status: 500, message: `Model "${MODEL}" was not found. Set GEMINI_MODEL in .env.local to a current model.` };
    }
    if (err.status >= 500) {
      return { status: 503, message: "The AI service is having trouble. Please try again in a moment." };
    }
  }
  console.error(err);
  return { status: 500, message: "Something went wrong. Please try again." };
}
