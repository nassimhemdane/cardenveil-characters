<script>
  import { STATS, SUITS, USAGES } from '../../reference/index.js';
  import { ARCHETYPES, KINDS, bankExamples, detectArchetype, findArchetype, generateTemplates } from '../../reference/capacityTemplates.js';
  import { pictoDataUrl, pictoFromImage, suitColor } from '../../reference/pictos.js';
  import { blankItem } from '../../model/sheet.js';
  import { readPortrait } from '../../model/portrait.js';
  import { capacityCost, capacityReport, incantationStat } from '../../rules/capacities.js';
  import { integer } from '../../rules/derive.js';
  import { prefs } from '../../store/prefs.svelte.js';
  import Field from '../Field.svelte';
  import PictoPicker from '../PictoPicker.svelte';
  import AbilityFromTextDialog from '../AbilityFromTextDialog.svelte';
  import Tip from '../Tip.svelte';

  let { sheet, update, setSheet, confirm, notify, mode = 'aventure', readonly = false } = $props();

  const capacities = $derived(sheet.capacities ?? []);
  const masteries = $derived(sheet.elementalMasteries ?? []);
  const report = $derived(capacityReport(sheet));
  const campaign = $derived(mode === 'campagne');
  const detected = $derived(detectArchetype(sheet));
  let open = $state({});
  let imageError = $state('');
  let pictoPicker = $state();
  let pictoTarget = $state(null);
  let generatorOpen = $state(false);
  let archetypeId = $state('');
  let generating = $state(false);

  const suit = id => SUITS.find(item => item.id === id);
  const snapshot = value => $state.snapshot(value) ?? [];
  const kindOf = capacity => KINDS.find(kind => kind.name === capacity?.name?.trim());

  async function uploadImage(event, path) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    imageError = '';
    try { update(path, await readPortrait(file, 384)); } catch (error) { imageError = error.message; }
  }
  function openPicto(path, capacity) {
    pictoTarget = path;
    const current = pictoFromImage(capacity?.image ?? sheet.totem?.image);
    pictoPicker.open({ picto: current?.picto ?? null, color: current?.color ?? null, suit: capacity?.cost?.color ?? '' });
  }
  // Capacité décrite en langage naturel, traduite via l'ontologie : coût de base 10, réductions calculées ici.
  let abilityDialog = $state();
  function addFromText(fields, _ability, target) {
    if (target === 'totem') {
      update('totem', { ...snapshot(sheet.totem ?? {}), nom: fields.nom, description: fields.description });
      notify?.(`Totem « ${fields.nom} » enregistré.`, 'success');
      return;
    }
    const { color, ...rest } = fields;
    const blank = blankItem('capacities');
    const item = { ...blank, ...rest, value: { ...blank.value, ...rest.value }, cost: { ...blank.cost, color, base: 10 } };
    const incantation = capacityCost(sheet, item).incantation;
    if (incantation) item.cost.incantationReduction = incantation.value;
    const total = capacityCost(sheet, item).total;
    if (total) item.cost.total = total.value;
    const index = capacities.length;
    update('capacities', [...snapshot(capacities), item]);
    open = { ...open, [index]: true };
    notify?.(`${item.name} ajoutée (coût de base 10).`, 'success');
  }
  function addCapacity() {
    const index = capacities.length;
    update('capacities', [...snapshot(capacities), blankItem('capacities')]);
    open = { ...open, [index]: true };
  }
  async function removeCapacity(index) {
    const name = capacities[index]?.name?.trim() || 'cette capacité';
    if (!(await confirm({ title: 'Retirer la capacité', message: `${name} sera retirée de la fiche.`, confirmLabel: 'Retirer', danger: true }))) return;
    update('capacities', snapshot(capacities).filter((_, position) => position !== index));
    open = {};
  }
  function move(index, delta) {
    const list = snapshot(capacities);
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    update('capacities', list);
    open = { ...open, [index]: open[target], [target]: open[index] };
  }
  async function removeMastery(index) {
    if (!(await confirm({ title: 'Retirer la maîtrise', message: 'Cette maîtrise élémentaire sera retirée de la fiche.', confirmLabel: 'Retirer', danger: true }))) return;
    update('elementalMasteries', snapshot(masteries).filter((_, position) => position !== index));
  }

  function openGenerator() {
    archetypeId = detected?.id ?? archetypeId ?? '';
    generatorOpen = true;
  }
  async function generate() {
    const archetype = findArchetype(archetypeId);
    if (!archetype) return;
    if (capacities.length && !(await confirm({ title: 'Générer 8 modèles', message: `Les 8 modèles de l'archétype ${archetype.label} seront ajoutés aux ${capacities.length} capacité${capacities.length > 1 ? 's' : ''} déjà présente${capacities.length > 1 ? 's' : ''}.`, confirmLabel: 'Générer' }))) return;
    generating = true;
    try {
      const generated = generateTemplates($state.snapshot(sheet), archetype);
      for (const entry of generated) {
        try { entry.capacity.image = await pictoDataUrl(entry.kind.picto, suitColor(entry.kind.color)); } catch { entry.capacity.image = ''; }
      }
      const next = $state.snapshot(sheet);
      next.capacities = [...(next.capacities ?? []), ...generated.map(entry => entry.capacity)];
      setSheet(next);
      generatorOpen = false;
      notify?.(`8 modèles ajoutés pour l'archétype ${archetype.label}. Adaptez-les et reliez-les au Totem.`, 'success');
    } finally {
      generating = false;
    }
  }
</script>

{#snippet imageTools(path, capacity)}
  {@const src = path.split('.').reduce((node, key) => node?.[key], sheet)}
  <div class="forge-image-tools">
    <span class="forge-image-thumb">{#if src}<img {src} alt="" />{/if}</span>
    {#if !readonly}
      <button type="button" class="forge-action" onclick={() => openPicto(path, capacity)}>Pictogramme…</button>
      <label class="forge-action">Image…<input type="file" accept="image/*" hidden onchange={event => uploadImage(event, path)} /></label>
      {#if src}<button type="button" class="forge-action" onclick={() => update(path, '')}>Retirer</button>{/if}
    {/if}
  </div>
{/snippet}

<div class="forge-totem">
  <Tip title="Le Totem d'abord.">Le Totem est la mécanique centrale du personnage : il modifie les règles et interagit avec les cartes (bloquer, défausser, exploiter une valeur ou une couleur). Décrivez-le en sept points : archétype, activation, mécanique centrale, évolution, application, limites, interaction avec les capacités. <strong>Chaque capacité doit ensuite se relier au Totem</strong> : elle l'exploite, le prolonge ou le renforce.</Tip>
  <div class="forge-totem-card">
    <div class="forge-totem-fields">
      <Field {sheet} {update} path="totem.nom" label="Nom du Totem" {readonly} help="Un nom court qui évoque la mécanique." />
      <Field {sheet} {update} path="totem.description" label="Fonctionnement" multiline rows={4} {readonly}
        placeholder="Activation, mécanique centrale, évolution, application, limites, interaction avec les capacités…" />
      {#if !readonly}
        <button type="button" class="forge-action" onclick={() => abilityDialog.open($state.snapshot(sheet), 'totem')}
          title="Décrire le Totem en langage naturel : Gemini le traduit via l'ontologie Cardenveil">Totem depuis un texte</button>
      {/if}
    </div>
    {@render imageTools('totem.image', null)}
  </div>
  {#if imageError}<p class="forge-field-error" role="alert">{imageError}</p>{/if}

  <div class="forge-capacities-head">
    <p class="section-label">Capacités <span class="forge-count">{report.known}{#if report.limit !== null} / {report.limit}{/if}</span></p>
    <div class="forge-capacities-tools">
      {#if !readonly}
        <button type="button" class="forge-action" onclick={openGenerator} title="8 capacités types de votre archétype, à adapter">Générer 8 modèles</button>
        <button type="button" class="forge-action" onclick={() => abilityDialog.open($state.snapshot(sheet))} title="Décrire une capacité en langage naturel : Gemini la traduit via l'ontologie Cardenveil">Depuis un texte</button>
        <button type="button" class="button" onclick={addCapacity}>+ Capacité</button>
      {/if}
    </div>
  </div>
  <Tip>Les capacités se créent avec le MJ. Vous pouvez en connaître <strong>⌊Esprit ÷ 2⌋ + 1</strong> au maximum. Le coût d'une capacité est d'abord réduit de <strong>(caractéristique d'incantation − 10)</strong>. Pour une construction équilibrée : 2 ♦, 2 ♣, 2 ♥, 2 ♠ ; au moins 2 bonus actions et 1 réaction ; un contrôle dur, une capacité avec concentration, une réaction qui protège, de la mobilité, un renforcement, et une capacité signature liée au Totem. « Générer 8 modèles » produit cette ossature pour votre archétype, à adapter ensuite.</Tip>
  {#if report.issues.length}
    <ul class="forge-diagnostics">{#each report.issues as issue}<li data-severity={issue.severity}>{issue.message}</li>{/each}</ul>
  {/if}

  {#if generatorOpen && !readonly}
    <div class="forge-generator">
      <label class="forge-field">
        <span class="forge-field-label">Archétype{#if detected} <span class="forge-optional">détecté d'après vos caractéristiques : {detected.label}</span>{/if}</span>
        <select bind:value={archetypeId}>
          <option value="">—</option>
          {#each [1, 2, 3] as kind}
            <optgroup label={kind === 1 ? 'Une caractéristique' : kind === 2 ? 'Deux caractéristiques (principale → secondaire)' : 'Trois caractéristiques équilibrées'}>
              {#each ARCHETYPES.filter(item => item.kind === kind) as item (item.id)}
                <option value={item.id}>{item.label}{item.published ? ` — ${item.published} personnage${item.published > 1 ? 's' : ''} publié${item.published > 1 ? 's' : ''}` : ''}</option>
              {/each}
            </optgroup>
          {/each}
        </select>
      </label>
      {#if findArchetype(archetypeId)}<p class="forge-group-note">{findArchetype(archetypeId).description} Les coûts par défaut sont les coûts médians des capacités publiées de même couleur et type.</p>{/if}
      <div class="forge-confirm-actions">
        <button type="button" class="forge-action" onclick={() => (generatorOpen = false)}>Annuler</button>
        <button type="button" class="button primary" disabled={!findArchetype(archetypeId) || generating} onclick={generate}>{generating ? 'Génération…' : 'Générer'}</button>
      </div>
    </div>
  {/if}

  {#if capacities.length}
    <ol class="forge-capacities">
      {#each capacities as capacity, index (index)}
        {@const cost = capacityCost(sheet, capacity)}
        {@const color = suit(capacity.cost?.color)}
        {@const kind = kindOf(capacity)}
        <li class="forge-capacity" data-open={open[index] ? 'true' : undefined}>
          {#if kind && prefs.tutorial}
            <p class="forge-tip is-compact forge-capacity-tip"><strong>{kind.name}.</strong> {kind.tip}{#if bankExamples(kind).length}{' '}Exemples publiés : {bankExamples(kind).map(example => example.name).join(', ')}.{/if}</p>
          {/if}
          <button type="button" class="forge-capacity-summary" aria-expanded={Boolean(open[index])} onclick={() => (open = { ...open, [index]: !open[index] })}>
            <span class="forge-capacity-icon">{#if capacity.image}<img src={capacity.image} alt="" />{:else}<span class="forge-suit" data-red={color?.red ? 'true' : undefined}>{color?.glyph ?? '◇'}</span>{/if}</span>
            <span class="forge-capacity-name">{#if capacity.name?.trim()}{capacity.name}{:else}<span class="forge-unnamed">Sans nom</span>{/if}</span>
            {#if capacity.usage}<span class="forge-capacity-usage">{capacity.usage}</span>{/if}
            {#if capacity.incantation}<span class="forge-capacity-stat">{capacity.incantation}</span>{/if}
            <span class="forge-capacity-cost" title="Coût total"><span class="forge-suit" data-red={color?.red ? 'true' : undefined}>{color?.glyph ?? '◇'}</span>{capacity.cost?.total ?? ''}</span>
            <span class="forge-capacity-prepared">{capacity.prepared ? '●' : '○'}</span>
            <span class="forge-section-chevron" aria-hidden="true"></span>
          </button>
          {#if open[index]}
            <div class="forge-capacity-body">
              <div class="forge-grid forge-grid-capacity">
                <Field {sheet} {update} path={`capacities.${index}.name`} label="Nom" {readonly} />
                <Field {sheet} {update} path={`capacities.${index}.usage`} label="Usage" list="forge-usages" {readonly} />
                <label class="forge-field">
                  <span class="forge-field-label">Couleur</span>
                  <select value={capacity.cost?.color ?? ''} disabled={readonly} onchange={event => update(`capacities.${index}.cost.color`, event.currentTarget.value)}>
                    <option value="">—</option>
                    {#each SUITS as item}<option value={item.id} selected={capacity.cost?.color === item.id}>{item.glyph} {item.label}</option>{/each}
                    {#if capacity.cost?.color && !color}<option value={capacity.cost.color}>{capacity.cost.color}</option>{/if}
                  </select>
                </label>
                <label class="forge-field">
                  <span class="forge-field-label">Incantation</span>
                  <select value={incantationStat(capacity.incantation)?.label ?? capacity.incantation ?? ''} disabled={readonly} onchange={event => update(`capacities.${index}.incantation`, event.currentTarget.value)}>
                    <option value="">—</option>
                    {#each STATS as stat}<option value={stat.label} selected={incantationStat(capacity.incantation)?.label === stat.label}>{stat.label}</option>{/each}
                    {#if capacity.incantation && !incantationStat(capacity.incantation)}<option value={capacity.incantation}>{capacity.incantation}</option>{/if}
                  </select>
                </label>
                <label class="forge-field forge-check">
                  <input type="checkbox" checked={capacity.prepared === true} disabled={readonly} onchange={event => update(`capacities.${index}.prepared`, event.currentTarget.checked)} />
                  <span>Préparée</span>
                </label>
              </div>

              <div class="forge-cost">
                <Field {sheet} {update} path={`capacities.${index}.cost.base`} label="Base" compact {readonly} />
                <span class="forge-cost-op">−</span>
                <div class="forge-cost-cell">
                  <Field {sheet} {update} path={`capacities.${index}.cost.incantationReduction`} label="Incantation" compact {readonly} />
                  {#if cost.incantation}
                    <span class="forge-cost-calc" title={cost.incantation.formula}><span class="forge-calc-mark">ƒ</span>{cost.incantation.value}
                      {#if !readonly && integer(capacity.cost?.incantationReduction) !== cost.incantation.value}<button type="button" class="forge-action" onclick={() => update(`capacities.${index}.cost.incantationReduction`, cost.incantation.value)}>↻</button>{/if}
                    </span>
                  {/if}
                </div>
                {#if campaign}
                  <span class="forge-cost-op">−</span>
                  <Field {sheet} {update} path={`capacities.${index}.cost.colorReduction`} label="Couleur" compact {readonly} />
                  <span class="forge-cost-op">−</span>
                  <Field {sheet} {update} path={`capacities.${index}.cost.awakeningReduction`} label="Éveil" compact {readonly} />
                  <span class="forge-cost-op">−</span>
                  <Field {sheet} {update} path={`capacities.${index}.cost.weaponMasteryReduction`} label="Maîtrise d'arme" compact {readonly} />
                {/if}
                <span class="forge-cost-op">=</span>
                <div class="forge-cost-cell">
                  <Field {sheet} {update} path={`capacities.${index}.cost.total`} label="Total" compact {readonly} />
                  {#if cost.total}
                    <span class="forge-cost-calc" title={cost.total.formula}><span class="forge-calc-mark">ƒ</span>{cost.total.value}
                      {#if !readonly && integer(capacity.cost?.total) !== cost.total.value}<button type="button" class="forge-action" onclick={() => update(`capacities.${index}.cost.total`, cost.total.value)}>↻</button>{/if}
                    </span>
                  {/if}
                </div>
                <Field {sheet} {update} path={`capacities.${index}.value.main`} label="Valeur" compact {readonly} placeholder="X dégâts de base" />
                <Field {sheet} {update} path={`capacities.${index}.save`} label="Sauvegarde" compact {readonly} placeholder="Acrobaties (moitié)" />
              </div>
              <Field {sheet} {update} path={`capacities.${index}.description`} label="Description" multiline rows={3} {readonly} placeholder="Effet, portée, durée, concentration, cibles… et lien avec le Totem." />
              <div class="forge-capacity-foot">
                {@render imageTools(`capacities.${index}.image`, capacity)}
                {#if !readonly}
                  <div class="forge-capacity-tools">
                    <button type="button" class="forge-action" disabled={index === 0} onclick={() => move(index, -1)}>↑</button>
                    <button type="button" class="forge-action" disabled={index === capacities.length - 1} onclick={() => move(index, 1)}>↓</button>
                    <button type="button" class="forge-action forge-action-danger" onclick={() => removeCapacity(index)}>Retirer</button>
                  </div>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  {:else}
    <p class="forge-group-note">Aucune capacité.</p>
  {/if}

  {#if campaign}
    <p class="section-label forge-subtitle">Maîtrises élémentaires</p>
    {#if masteries.length}
      <ul class="forge-editable-list">
        {#each masteries as _, index}
          <li class="forge-inline-row">
            <Field {sheet} {update} path={`elementalMasteries.${index}.element`} label="Élément" {readonly} />
            <Field {sheet} {update} path={`elementalMasteries.${index}.level`} label="Niveau" compact {readonly} />
            {#if !readonly}<button type="button" class="forge-action forge-action-danger" onclick={() => removeMastery(index)}>Retirer</button>{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if !readonly}<button type="button" class="forge-action" onclick={() => update('elementalMasteries', [...snapshot(masteries), blankItem('elementalMasteries')])}>+ Maîtrise élémentaire</button>{/if}
  {/if}
</div>

<PictoPicker bind:this={pictoPicker} onpick={({ image }) => { if (pictoTarget) update(pictoTarget, image); }} />
<AbilityFromTextDialog bind:this={abilityDialog} onadd={addFromText} />
<datalist id="forge-usages">{#each USAGES as usage}<option value={usage}></option>{/each}</datalist>
