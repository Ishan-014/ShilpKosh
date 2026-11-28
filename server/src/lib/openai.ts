import OpenAI from 'openai';
import { config, hasOpenAI } from '../config.js';

let client: OpenAI | null = null;

export function openai(): OpenAI {
  if (!hasOpenAI()) throw new AiNotConfiguredError();
  if (!client) client = new OpenAI({ apiKey: config.openai.apiKey });
  return client;
}

export class AiNotConfiguredError extends Error {
  status = 503;
  constructor() {
    super('OPENAI_API_KEY is not set on the server. Add it to server/.env (see docs/SETUP.md).');
  }
}

/** Reasoning models (gpt-5.x / gpt-6.x / o-series) accept a reasoning effort; older ones reject it. */
export function reasoningFor(model: string, effort = config.openai.reasoningEffort) {
  if (!effort) return undefined;
  return /^(gpt-[5-9]|o\d)/.test(model) ? { effort: effort as OpenAI.ReasoningEffort } : undefined;
}

export type InputContent =
  | { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string; detail: 'low' | 'high' | 'auto' };

/**
 * Ask the model for JSON that matches `schema` exactly (Structured Outputs).
 */
export async function structured<T>(opts: {
  name: string;
  instructions: string;
  content: InputContent[];
  schema: Record<string, unknown>;
  model?: string;
}): Promise<T> {
  const model = opts.model ?? config.openai.model;
  const res = await openai().responses.create({
    model,
    instructions: opts.instructions,
    input: [{ role: 'user', content: opts.content }],
    reasoning: reasoningFor(model),
    text: {
      format: { type: 'json_schema', name: opts.name, schema: opts.schema, strict: true },
    },
  });
  const text = res.output_text;
  if (!text) throw new Error('Model returned no output');
  return JSON.parse(text) as T;
}

/** Helpers to build strict JSON schemas compactly. */
export const S = {
  str: (description?: string) => ({ type: 'string', ...(description ? { description } : {}) }),
  num: (description?: string) => ({ type: 'number', ...(description ? { description } : {}) }),
  int: (description?: string) => ({ type: 'integer', ...(description ? { description } : {}) }),
  bool: (description?: string) => ({ type: 'boolean', ...(description ? { description } : {}) }),
  nullable: (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] }),
  enum: (values: readonly string[], description?: string) => ({
    type: 'string',
    enum: values,
    ...(description ? { description } : {}),
  }),
  arr: (items: Record<string, unknown>, description?: string) => ({
    type: 'array',
    items,
    ...(description ? { description } : {}),
  }),
  obj: (properties: Record<string, unknown>, description?: string) => ({
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
    ...(description ? { description } : {}),
  }),
  bilingual: (description: string) =>
    S.obj({ en: S.str(`${description} (English)`), hi: S.str(`${description} (Hindi, Devanagari)`) }),
};
