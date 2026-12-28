<script>
  // PV, armure, mouvement, seuils, ressources, ruptures, pioche : valeur de la fiche ✎, règle ou médiane ƒ.
  import { npcSuggestions, tierOf } from '../../rules/npc.js';
  import { MANAGED_PATHS, distributionOf } from '../../rules/distribution.js';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, schema, synchronize, pendingCount = 0, readonly = false } = $props();
  const suggestions = $derived(Object.fromEntries(npcSuggestions(npc).map(item => [item.path, item])));
  const managed = $derived(Boolean(distributionOf(npc)));
  const tier = $derived(tierOf(npc));
  const readPath = path => path.split('.').reduce((node, key) => node?.[key], npc);
  const status = path => {
    const item = suggestions[path];
    if (!item) return null;
    const value = readPath(path);
    if (value === null || value === undefined || value === '') return 'empty';
    return Number(value) === Number(item.value) ? 'match' : item.kind === 'bank' ? 'bank' : 'differs';
  };
  const ROWS = [
    { title: 'Vitalité et défense', fields: [['derived.pvMax', 'PV max'], ['defense.armure', 'Armure (0–8)']] },
    { title: 'Mouvement et seuils', fields: [['derived.mouvement', 'Mouvement (m)'], ['derived.initiative', 'Initiative'], ['derived.zoneControle', 'Zone de contrôle (m)'], ['derived.seuilMiss', 'Seuil de miss'], ['derived.seuilCritique', 'Seuil de critique'], ['derived.seuilPerception', 'Perception']] },
    { title: 'Ressources par round', fields: [['resources.actions', 'Actions'], ['resources.bonusActions', 'Bonus actions'], ['resources.reactions', 'Réactions'], ['resources.legendaryActions', 'Actions légendaires'], ['resources.legendaryReactions', 'Réactions légendaires']] },
    { title: 'Ruptures et pioche', fields: [['legendaryBreaks.nombre', 'Ruptures légendaires'], ['passives.pioche', 'Pioche'], ['legendaryBreaks.sacrificeSupplementaire', 'Sacrifice supplémentaire']] },
  ];
</script>

<div class="forge-derived">
  <Tip>Les <strong>PV sont fixes</strong>, choisis selon le niveau de puissance (médianes publiées : 20, 60, 160, 160, 380, 800 par tier). <strong>Armure</strong> : réduction passive de 0 à 8, estimée d'après la CA source de façon à peu près logarithmique (5–6 pour les grandes valeurs, 8 pour les cas extrêmes). <strong>Initiative</strong> = 2 × mod. d'Agilité. <strong>Mouvement</strong> : 10 m de référence pour un PNJ converti, adapté si la source est lente ou rapide. <strong>Seuil de critique</strong> : le maximum du dé de chaque arme (une attaque au d12 critique sur 12). <strong>Zone de contrôle</strong> : 1,5 m, 3 à 5 m si étendue. Les ressources (actions, bonus, réactions), les <strong>ruptures légendaires</strong> (0 à 5) et la <strong>pioche</strong> suivent le tier{#if tier} : {tier.name} → {tier.actions ?? 'libre'} / {tier.bonusActions ?? 'libre'} / {tier.reactions ?? 'libre'}, {tier.breaks ?? 'libre'} rupture(s), pioche {tier.draw ? `${tier.draw[0]}–${tier.draw[1]}` : 'libre'}{/if}. ƒ indique la règle ou, à défaut, la médiane du bestiaire ; « Synchroniser » remplit les champs vides. Avec la répartition automatique du profil abstrait, les PV et les ressources viennent de l'équivalent joueurs ; une valeur saisie ici est fixée, et la vider la rend au calcul.</Tip>
  <div class="forge-derived-head">
    <p class="forge-legend"><span><span class="forge-entry-mark">✎</span> fiche</span><span><span class="forge-calc-mark">ƒ</span> règle ou médiane du tier</span></p>
    {#if !readonly && pendingCount}<button type="button" class="button" onclick={synchronize}>Synchroniser ({pendingCount})</button>{/if}
  </div>
  <div class="forge-profile-groups">
    {#each ROWS as group}
      <div>
        <p class="section-label forge-derived-title">{group.title}</p>
        <ul class="forge-derived-list">
          {#each group.fields as [path, label]}
            {@const item = suggestions[path]}
            <li class="forge-derived-row forge-derived-row-npc" data-status={status(path) ?? undefined}>
              <span class="forge-derived-label">{label}</span>
              <span class="forge-derived-input"><Field sheet={npc} {update} {schema} path={path} compact {readonly} lazy={managed && MANAGED_PATHS.includes(path)} /></span>
              {#if item}
                <span class="forge-derived-calc" title={`${item.formula} — ${item.source}`}><span class="forge-calc-mark" aria-hidden="true">ƒ</span><strong>{item.value}</strong><span class="forge-derived-formula">{item.formula}</span></span>
                <span class="forge-derived-state">
                  {#if status(path) === 'match'}<span class="forge-derived-ok">✓</span>
                  {:else if !readonly}<button type="button" class="forge-action" onclick={() => update(path, item.value)}>{status(path) === 'empty' ? 'Remplir' : 'Appliquer'}</button>{/if}
                </span>
              {:else}<span></span><span></span>{/if}
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </div>
</div>
