import axios from "axios";
import { env } from "../Environment";
import { NpcToStatBlock } from "./CardenveilNpcImporter";

/** One `?pnj=` request: a bestiary identifier and how many instances to add. */
export interface BestiaryRequest {
  id: string;
  count: number;
}

const MAX_INSTANCES = 20;

/**
 * Parse `gobelin:2,troll` into independent requests. Unknown or malformed parts are dropped
 * rather than guessed; counts are clamped so a typo cannot flood the encounter.
 */
export function parseBestiaryQuery(value: string | null): BestiaryRequest[] {
  if (!value) return [];
  const requests: BestiaryRequest[] = [];
  for (const part of value.split(",")) {
    const match = part.trim().match(/^([a-z0-9][a-z0-9_-]*)(?::(\d{1,2}))?$/i);
    if (!match) continue;
    const count = Math.min(MAX_INSTANCES, Math.max(1, Number(match[2] || 1)));
    requests.push({ id: match[1].toLowerCase(), count });
  }
  return requests;
}

/** Fetch each requested bestiary entry from the static data folder and add it to the encounter. */
export async function importBestiaryRequests(
  requests: BestiaryRequest[],
  addStatBlock: (statBlock: Record<string, unknown>) => void,
  fetchNpc: (id: string) => Promise<Record<string, unknown>> = async id =>
    (await axios.get(`${env.BaseUrl}/data/bestiaire/${encodeURIComponent(id)}.json`)).data,
  toStatBlock: (source: Record<string, unknown>) => any = NpcToStatBlock
): Promise<{ added: string[]; missing: string[] }> {
  const added: string[] = [];
  const missing: string[] = [];
  for (const request of requests) {
    try {
      const source = await fetchNpc(request.id);
      const statBlock = toStatBlock(source);
      for (let index = 0; index < request.count; index++) addStatBlock(statBlock);
      added.push(`${statBlock.Name}${request.count > 1 ? ` ×${request.count}` : ""}`);
    } catch {
      missing.push(request.id);
    }
  }
  return { added, missing };
}
