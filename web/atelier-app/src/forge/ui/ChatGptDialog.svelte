<script>
  // Connexion de ChatGPT à la Forge : clé Forge et adresse du connecteur MCP à coller dans ChatGPT.
  import { createKey, getKey, mcpUrl } from '../store/chatgpt.js';

  let { confirm, notify, onkey = () => {} } = $props();
  let dialog;
  let key = $state(getKey());
  const url = $derived(key ? mcpUrl(key) : '');

  export function open() {
    key = getKey();
    dialog.showModal();
  }

  async function generate() {
    if (key) {
      const ok = await confirm({
        title: 'Régénérer la clé',
        message: 'L\'ancienne adresse cessera de fonctionner : il faudra modifier le connecteur dans ChatGPT. Les fiches en attente sur l\'ancienne clé ne seront plus listées.',
        confirmLabel: 'Régénérer',
        danger: true,
      });
      if (!ok) return;
    }
    key = createKey();
    onkey(key);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); notify('Adresse du connecteur copiée.', 'success'); }
    catch { notify('Copie impossible : sélectionnez l\'adresse et copiez-la.', 'error'); }
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-chatgpt" aria-labelledby="forge-chatgpt-title">
  <form method="dialog">
    <h2 id="forge-chatgpt-title">Connecter ChatGPT à la Forge</h2>
    <p>ChatGPT peut lire les règles, les PJ et les PNJ du site, créer une fiche vérifiée avec les mêmes calculs que la Forge, puis vous l'envoyer : elle arrive ici, dans « Reçues de ChatGPT », et par un lien dans la conversation.</p>
    {#if key}
      <label class="forge-chatgpt-url">
        <span>Adresse du connecteur (personnelle, ne la partagez pas)</span>
        <input readonly value={url} onfocus={event => event.currentTarget.select()} />
      </label>
      <ol class="forge-chatgpt-steps">
        <li>Dans ChatGPT, activez le mode développeur : <em>Paramètres → Applications et connecteurs → Paramètres avancés</em> (les intitulés peuvent varier selon votre version et votre abonnement).</li>
        <li>Créez un connecteur : nom « Forge Cardenveil », l'adresse ci-dessus, authentification « Aucune ».</li>
        <li>Dans une conversation, activez le connecteur et demandez par exemple : « Crée un PNJ de tier 3, un chasseur de la forêt, et envoie-le dans ma Forge ».</li>
      </ol>
      <p class="forge-chatgpt-note">Pour qu'il retouche une de vos fiches, utilisez « Envoyer à ChatGPT » dans la fiche, puis demandez-lui de lire les fiches de la Forge.</p>
    {:else}
      <p>Commencez par créer votre clé Forge. Elle reste dans ce navigateur et identifie votre boîte d'envoi.</p>
    {/if}
    <div class="forge-confirm-actions">
      <button type="button" class="button" onclick={generate}>{key ? 'Régénérer la clé' : 'Créer ma clé'}</button>
      {#if key}<button type="button" class="button" onclick={copy}>Copier l'adresse</button>{/if}
      <button type="submit" class="button primary">Fermer</button>
    </div>
  </form>
</dialog>
