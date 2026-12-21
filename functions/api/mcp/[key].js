// Connecteur MCP de la Forge pour ChatGPT : https://<site>/api/mcp/<clé Forge>.
import { handleMcp } from '../../_lib/mcp.js';
import { KEY_PATTERN, d1Inbox, ownerOf } from '../../_lib/inbox.js';

export async function onRequest({ request, env, params }) {
  const key = String(params.key ?? '');
  if (!KEY_PATTERN.test(key)) return new Response('Clé Forge invalide.', { status: 404 });
  if (!env.INITIATIVE) return new Response('Base D1 INITIATIVE non configurée.', { status: 503 });
  const origin = new URL(request.url).origin;
  // Données publiques du site, lues directement dans les fichiers statiques du déploiement.
  const assets = async path => {
    const response = await env.ASSETS.fetch(new Request(origin + path));
    if (!response.ok || !(response.headers.get('Content-Type') ?? '').includes('json')) return null;
    return response.json();
  };
  try {
    return await handleMcp(request, { assets, inbox: d1Inbox(env.INITIATIVE), owner: await ownerOf(key), origin });
  } catch (error) {
    console.error('MCP Forge', error);
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Erreur interne de la Forge.' } }, { status: 500 });
  }
}
