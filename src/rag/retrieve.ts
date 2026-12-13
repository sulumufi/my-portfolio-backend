import type { SupabaseClient } from "@supabase/supabase-js";
import type { Pool } from "pg";

export interface Chunk {
  id: string;
  kind: "profile" | "skills" | "job" | "project" | "education";
  line_id: string | null;
  station_id: string | null;
  content: string;
  similarity: number;
}

export type SearchChunks = (embedding: number[], queryText: string) => Promise<Chunk[]>;
/** A tiny query, so the database counts as active (Supabase pauses idle free projects). */
export type PingDatabase = () => Promise<void>;

export function createSupabasePing(supabase: SupabaseClient): PingDatabase {
  return async () => {
    const { error } = await supabase.from("documents").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw new Error(`database ping failed: ${error.message}`);
  };
}

export function createPgPing(pool: Pool): PingDatabase {
  return async () => {
    await pool.query("select 1");
  };
}

/** Hybrid (vector + keyword) search through the match_chunks SQL function. */
export function createChunkSearch(
  supabase: SupabaseClient,
  { matchCount, minSimilarity }: { matchCount: number; minSimilarity: number },
): SearchChunks {
  return async (embedding, queryText) => {
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: `[${embedding.join(",")}]`,
      query_text: queryText,
      match_count: matchCount,
      min_similarity: minSimilarity,
    });
    if (error) throw new Error(`match_chunks failed: ${error.message}`);
    return (data ?? []) as Chunk[];
  };
}

/** Same search over a direct Postgres connection (e.g. locally, with the database password). */
export function createPgChunkSearch(
  pool: Pool,
  { matchCount, minSimilarity }: { matchCount: number; minSimilarity: number },
): SearchChunks {
  return async (embedding, queryText) => {
    const { rows } = await pool.query<Chunk>(
      "select id, kind, line_id, station_id, content, similarity from match_chunks($1::vector, $2, $3, $4)",
      [`[${embedding.join(",")}]`, queryText, matchCount, minSimilarity],
    );
    return rows;
  };
}
