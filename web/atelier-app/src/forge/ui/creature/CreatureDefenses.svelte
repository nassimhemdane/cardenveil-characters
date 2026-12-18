<script>
  import { SKILLS, STATS } from '../../reference/index.js';
  import { CREATURE_BANK } from '../../rules/npc.js';
  import { plain } from '../../rules/numbers.js';
  import TagList from '../TagList.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, readonly = false } = $props();
  const vocab = CREATURE_BANK.vocabulary;
  const mastered = $derived((npc.skills?.maitrisees ?? []).map(plain));
  function toggle(skill) {
    const current = npc.skills?.maitrisees ?? [];
    const has = current.some(item => plain(item) === skill.id);
    update('skills.maitrisees', has ? current.filter(item => plain(item) !== skill.id) : [...current, skill.id]);
  }
</script>

<div class="forge-defenses">
  <Tip>Une <strong>résistance</strong> est majeure par défaut (dégâts divisés par 2) ; une résistance mineure doit être dite telle. Résistance et vulnérabilité de même niveau s'annulent. Les <strong>immunités</strong> couvrent aussi les conditions (effrayé, charmé, à terre…). Les <strong>compétences maîtrisées</strong> servent aux jets de la créature ; ses sauvegardes utilisent la compétence indiquée par la capacité adverse.</Tip>
  <div class="forge-grid forge-grid-2">
    <TagList sheet={npc} {update} path="defense.resistancesMajeures" label="Résistances majeures" suggestions={vocab.resistances} {readonly} />
    <TagList sheet={npc} {update} path="defense.resistancesMineures" label="Résistances mineures" suggestions={vocab.resistances} {readonly} />
    <TagList sheet={npc} {update} path="defense.immunites" label="Immunités" suggestions={vocab.immunities} {readonly} />
    <TagList sheet={npc} {update} path="defense.vulnerabilitesMajeures" label="Vulnérabilités majeures" suggestions={vocab.vulnerabilities} {readonly} />
    <TagList sheet={npc} {update} path="defense.vulnerabilitesMineures" label="Vulnérabilités mineures" suggestions={vocab.vulnerabilities} {readonly} />
  </div>
  <p class="section-label forge-subtitle">Compétences maîtrisées</p>
  <div class="forge-skill-groups">
    {#each STATS as stat (stat.id)}
      <section class="forge-skill-group" data-stat={stat.id}>
        <header><h3>{stat.label}</h3></header>
        <ul>
          {#each SKILLS.filter(skill => skill.stat === stat.id) as skill (skill.id)}
            {@const active = mastered.includes(skill.id)}
            <li><button type="button" class="forge-skill" aria-pressed={active} data-state={active ? 'active' : 'inactive'} disabled={readonly} title={skill.description} onclick={() => toggle(skill)}><span class="forge-mastery" aria-hidden="true"></span><span class="forge-skill-name">{skill.label}</span><span></span></button></li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</div>
