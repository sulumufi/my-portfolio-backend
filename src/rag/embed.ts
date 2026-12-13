import type { GoogleGenAI } from "@google/genai";

// KEEP IN SYNC with embedding-workload/ingest.mjs, which embedded the stored chunks.
// Vectors made with a different model, size or normalisation cannot be compared.
export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 768;

export type EmbedQuery = (text: string) => Promise<number[]>;

export function l2normalise(values: number[]): number[] {
  const len = Math.hypot(...values);
  if (!len) throw new Error("Embedding is a zero vector");
  return values.map((x) => x / len);
}

export function createQueryEmbedder(ai: GoogleGenAI): EmbedQuery {
  return async (text) => {
    const res = await ai.models.embedContent({
      model: EMBED_MODEL,
      contents: [text],
      config: { taskType: "RETRIEVAL_QUERY", outputDimensionality: EMBED_DIMS },
    });
    const values = res.embeddings?.[0]?.values;
    if (values?.length !== EMBED_DIMS) throw new Error(`Expected ${EMBED_DIMS} dimensions, got ${values?.length}`);
    return l2normalise(values); // truncated Gemini embeddings are not unit length
  };
}
