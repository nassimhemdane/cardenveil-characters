// The public reader key is SHA-256 of a private, randomly generated writer key.
const reply = (value, status = 200) => Response.json(value, {
  status, headers: {"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"}
});

export async function onRequest(context) {
  try {
    return await handle(context);
  } catch (error) {
    // D1 creates the table on the first share: before it, a read has nothing to find.
    if (/no such table/i.test(String(error?.message))) return reply({},404);
    return reply({error:"Erreur du service Initiative"},500);
  }
}

async function handle({request, env}) {
  const store = env.INITIATIVE;
  if (!store) return reply({error:"Base D1 INITIATIVE non configurée"},503);
  const id = new URL(request.url).searchParams.get("id");
  if (request.method === "GET") {
    if (!/^[a-f0-9]{64}$/.test(id || "")) return reply({},400);
    const row = await store.prepare("SELECT payload FROM initiative_views WHERE id=? AND expires>?")
      .bind(id, Date.now()).first();
    const state = row && JSON.parse(row.payload);
    return state ? reply(state) : reply({},404);
  }
  if (!["PUT","DELETE"].includes(request.method)) return reply({},405);
  const key = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!key || (request.headers.get("Origin") && request.headers.get("Origin") !== new URL(request.url).origin)) return reply({},403);
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
  const reader = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2,"0")).join("");
  if (request.method === "DELETE") {
    await store.prepare("DELETE FROM initiative_views WHERE id=?").bind(reader).run();
    return reply({});
  }
  if (Number(request.headers.get("Content-Length")) > 1000000) return reply({},413);
  const body = await request.text();
  if (body.length > 1000000) return reply({},413);
  let state;
  try {state=JSON.parse(body);} catch {return reply({},400);}
  if (!Array.isArray(state?.Combatants) || state.Combatants.some(c=>!c || typeof c.Name!=="string" || !Array.isArray(c.Tags))) return reply({},400);
  // Only a player projection can be published. Never accept a raw encounter backup.
  if (state.Combatants.some(c=>c.StatBlock || c.CurrentNotes || c.CurrentHP != null || c.Hidden)) return reply({},400);
  const projection = {
    ActiveCombatantId:state.ActiveCombatantId, RoundCounter:state.RoundCounter,
    CardenveilPhase:state.CardenveilPhase, Combatants:state.Combatants.map(c=>({
      Id:c.Id, Name:c.Name, Initiative:c.Initiative, HPDisplay:c.HPDisplay, HPColor:c.HPColor,
      HealthState:c.HealthState, Tags:c.Tags, ImageURL:c.ImageURL || "", Color:c.Color,
      AC:c.AC, ReactionsSpent:c.ReactionsSpent, IsPlayerCharacter:c.IsPlayerCharacter,
      CardenveilDetails:c.CardenveilDetails
    }))
  };
  if (!request.headers.get("X-Initiative-Update")) {
    await store.prepare("CREATE TABLE IF NOT EXISTS initiative_views (id TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL)").run();
    await store.prepare("DELETE FROM initiative_views WHERE expires <= ?").bind(Date.now()).run();
  }
  await store.prepare("INSERT OR REPLACE INTO initiative_views(id,payload,expires) VALUES(?,?,?)")
    .bind(reader,JSON.stringify(projection),Date.now()+43200000).run();
  return reply({id:reader});
}
