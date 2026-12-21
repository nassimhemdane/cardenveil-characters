<script>
  import { CODE_LIST, DAMAGE_MODES, NPC_USAGES, blankNpcItem } from '../../model/npc.js';
  import { CAPACITY_CODES } from '../../model/npc.js';
  import { CREATURE_BANK, NPC_SKILLS, applyCapacityCode, defaultDamage, defaultDc, dominantStat, tierBank, tierOf } from '../../rules/npc.js';
  import { CREATURE_KINDS, STAT_PROFILES, creatureExamples, generateCreatureTemplates, kindsForTier } from '../../reference/creatureTemplates.js';
  import { pictoDataUrl, pictoFromImage } from '../../reference/pictos.js';
  import { NATURES, balanceChanges, capacityBalance, effectiveNature, expectedCategory, expectedDc, offensiveBudget } from '../../rules/balance.js';
  import { readPortrait } from '../../model/portrait.js';
  import { prefs } from '../../store/prefs.svelte.js';
  import Field from '../Field.svelte';
  import PictoPicker from '../PictoPicker.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, setSheet, updateMany, schema, confirm, notify, readonly = false } = $props();
  const offensive = $derived(offensiveBudget(npc));
  const pendingBalance = $derived(balanceChanges(npc));
  const fmt = value => (value === null || value === undefined ? '—' : Number.isInteger(value) ? String(value) : value.toFixed(1));
  function balanceAll() {
    const changes = pendingBalance;
    if (!changes.length) return;
    const undo = changes.map(change => ({ path: change.path, value: change.from ?? null }));
    updateMany(changes.map(({ path, value }) => ({ path, value })));
    notify?.(`${changes.length} valeur${changes.length > 1 ? 's' : ''} équilibrée${changes.length > 1 ? 's' : ''} sur le profil abstrait : ${changes.slice(0, 4).map(change => change.label).join(', ')}${changes.length > 4 ? '…' : ''}.`, 'success', { label: 'Annuler', run: () => updateMany(undo) });
  }
  const capacities = $derived(npc.capacities ?? []);
  const weapons = $derived(npc.weapons ?? []);
  const tier = $derived(tierOf(npc));
  const medians = $derived(tierBank(npc));
  const vocab = CREATURE_BANK.vocabulary;
  let open = $state({});
  let natureOpen = $state({});
  let picker = $state();
  let pictoTarget = $state(null);
  let generatorOpen = $state(false);
  let profileId = $state('flat');
  let generating = $state(false);
  let imageError = $state('');

  const snapshot = () => $state.snapshot(capacities);
  const kindOf = capacity => CREATURE_KINDS.find(kind => kind.name === capacity?.name?.trim());
  const codeClass = code => (code?.startsWith('R') ? 'code-r' : code?.startsWith('N') ? 'code-n' : 'code-at');
  const codeLabel = code => (CAPACITY_CODES[code] ? `${CAPACITY_CODES[code].family}${code === 'AT' ? '' : ` ${code.slice(1)}`} · ${CAPACITY_CODES[code].cost}` : code ?? '—');
  const overRank = code => tier && CAPACITY_CODES[code] && CAPACITY_CODES[code].rank > tier.rank;

  function write(index, change) {
    const list = snapshot();
    change(list[index]);
    applyCapacityCode(list[index]);
    update('capacities', list);
  }
  function addCapacity() {
    const index = capacities.length;
    const capacity = blankNpcItem('capacities');
    capacity.damage = weapons[0] ? [{ mode: 'DB', value: defaultDamage('AT', 'DB'), weaponId: weapons[0].id, damageType: weapons[0].typeDegats?.[0] ?? '' }] : [];
    applyCapacityCode(capacity);
    update('capacities', [...snapshot(), capacity]);
    open = { ...open, [index]: true };
  }
  async function removeCapacity(index) {
    if (!(await confirm({ title: 'Retirer la capacité', message: `${capacities[index]?.name?.trim() || 'Cette capacité'} sera retirée de la fiche.`, confirmLabel: 'Retirer', danger: true }))) return;
    update('capacities', snapshot().filter((_, position) => position !== index));
    open = {};
  }
  function move(index, delta) {
    const list = snapshot();
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    update('capacities', list);
    open = { ...open, [index]: open[target], [target]: open[index] };
  }
  const addDamage = index => write(index, capacity => { capacity.damage = [...(capacity.damage ?? []), { ...blankNpcItem('damage'), value: defaultDamage(capacity.code, 'DB'), weaponId: weapons[0]?.id ?? '', damageType: weapons[0]?.typeDegats?.[0] ?? '' }]; });
  const setDamage = (index, position, key, value) => write(index, capacity => { capacity.damage[position][key] = value; if (key === 'mode') capacity.damage[position].value = defaultDamage(capacity.code, value === 'FIXED' ? 'DB' : value); });
  const removeDamage = (index, position) => write(index, capacity => { capacity.damage.splice(position, 1); });
  const toggleSave = index => write(index, capacity => { capacity.save = capacity.save ? null : { ...blankNpcItem('save'), dc: defaultDc(npc) }; });

  async function uploadImage(event, path) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    imageError = '';
    try { update(path, await readPortrait(file, 384)); } catch (problem) { imageError = problem.message; }
  }
  function openPicto(index) {
    pictoTarget = `capacities.${index}.image`;
    const current = pictoFromImage(capacities[index]?.image);
    const code = capacities[index]?.code;
    picker.open({ picto: current?.picto ?? null, color: current?.color ?? (code?.startsWith('R') ? '#b42332' : '#222521') });
  }
  function openGenerator() {
    profileId = dominantStat(npc) ?? 'flat';
    generatorOpen = true;
  }
  async function generate() {
    const count = kindsForTier(npc.identity?.tier ?? 1).length;
    if (capacities.length && !(await confirm({ title: `Générer ${count} modèles`, message: `${count} modèles seront ajoutés aux ${capacities.length} capacité${capacities.length > 1 ? 's' : ''} présente${capacities.length > 1 ? 's' : ''}.`, confirmLabel: 'Générer' }))) return;
    generating = true;
    try {
      const generated = generateCreatureTemplates($state.snapshot(npc), { stat: profileId });
      for (const entry of generated) {
        const color = entry.capacity.code?.startsWith('R') ? '#b42332' : entry.capacity.code === 'AT' ? '#4b5346' : '#222521';
        try { entry.capacity.image = await pictoDataUrl(entry.kind.picto, color); } catch { entry.capacity.image = ''; }
      }
      const next = $state.snapshot(npc);
      next.capacities = [...(next.capacities ?? []), ...generated.map(entry => entry.capacity)];
      setSheet(next);
      generatorOpen = false;
      notify?.(`${generated.length} modèles ajoutés pour un ${tier?.name ?? 'tier non défini'} de profil ${STAT_PROFILES.find(item => item.id === profileId)?.label}. Adaptez-les.`, 'success');
    } finally {
      generating = false;
    }
  }
</script>

<div class="forge-totem">
  <Tip>Codes : <strong>AT</strong> attaque gratuite (coût 0), <strong>Assaut</strong> R1 / R2 / R3 (rouge, coûts 2 / 5 / 9), <strong>Manœuvre</strong> N1 / N2 / N3 (noir, 2 / 5 / 9). Le rang accessible dépend du tier : Standard jusqu'au rang 2, Majeur et plus jusqu'au rang 3 ; au-delà, le tracker avertit. Dégâts <strong>DB</strong> = multiple du dé d'une arme (2,5 DB en médiane pour AT) ; <strong>VB</strong> = (N × Mod) d6, avec N ≈ 7 (R1), 13 (R2), 19 (R3). Les attaques de zone imposent une <strong>sauvegarde</strong> (DC médian par tier : 15 / 15 / 18 / 19 / 18 / 19) et n'ont ni MISS ni CRIT. Une bonus action ne peut être qu'une auto-attaque de mêlée ; les réactions de mêlée sont Parade et Attaque d'opportunité. « Générer » produit une ossature typique de ce tier, tirée des {CREATURE_BANK.creatures} créatures publiées. Avec un profil abstrait renseigné, la <strong>nature</strong> de chaque capacité (dégâts purs, contrôle léger, contrôle lourd, protection, soin, utilitaire) fixe sa part offensive et sa catégorie attendue (dégâts → R ; contrôle lourd, protection, utilitaire → N) ; « Équilibrer » écrit les dégâts suggérés et les DC (= valeur de la caractéristique associée).</Tip>
  <div class="forge-capacities-head">
    <p class="section-label">Capacités <span class="forge-count">{capacities.length}{#if medians?.capacites} · médiane du tier {medians.capacites}{/if}</span></p>
    {#if !readonly}
      <div class="forge-capacities-tools">
        {#if offensive.defined}<button type="button" class="forge-action forge-sync" data-pending={pendingBalance.length ? 'true' : undefined} disabled={!pendingBalance.length} title={pendingBalance.length ? pendingBalance.map(change => change.label).join(' ; ') : 'Dégâts et DC conformes au profil abstrait'} onclick={balanceAll}>{pendingBalance.length ? `Équilibrer (${pendingBalance.length})` : '✓ Équilibré'}</button>{/if}
        <button type="button" class="forge-action" onclick={openGenerator}>Générer des modèles</button>
        <button type="button" class="button" onclick={addCapacity}>+ Capacité</button>
      </div>
    {/if}
  </div>
  {#if imageError}<p class="forge-field-error" role="alert">{imageError}</p>{/if}

  {#if generatorOpen && !readonly}
    <div class="forge-generator">
      <label class="forge-field">
        <span class="forge-field-label">Profil{#if dominantStat(npc)} <span class="forge-optional">détecté : {STAT_PROFILES.find(item => item.id === dominantStat(npc))?.label}</span>{/if}</span>
        <select bind:value={profileId}>{#each STAT_PROFILES as profile}<option value={profile.id} selected={profileId === profile.id}>{profile.label}</option>{/each}</select>
      </label>
      <p class="forge-group-note">{kindsForTier(npc.identity?.tier ?? 1).length} modèles pour un {tier?.name ?? 'tier non défini (comme un Sbire)'} : {kindsForTier(npc.identity?.tier ?? 1).map(kind => `${kind.name} (${kind.code})`).join(', ')}. Dégâts et DC = médianes du bestiaire.</p>
      <div class="forge-confirm-actions">
        <button type="button" class="forge-action" onclick={() => (generatorOpen = false)}>Annuler</button>
        <button type="button" class="button primary" disabled={generating} onclick={generate}>{generating ? 'Génération…' : 'Générer'}</button>
      </div>
    </div>
  {/if}

  {#if capacities.length}
    <ol class="forge-capacities">
      {#each capacities as capacity, index (index)}
        {@const kind = kindOf(capacity)}
        <li class="forge-capacity" data-open={open[index] ? 'true' : undefined}>
          {#if kind && prefs.tutorial}
            <p class="forge-tip is-compact forge-capacity-tip"><strong>{kind.name}.</strong> {kind.tip}{#if creatureExamples(kind).length}{' '}Exemples publiés : {creatureExamples(kind).map(example => `${example.name} (${example.creature})`).join(', ')}.{/if}</p>
          {/if}
          <button type="button" class="forge-capacity-summary forge-capacity-summary-npc" aria-expanded={Boolean(open[index])} onclick={() => (open = { ...open, [index]: !open[index] })}>
            <span class="forge-capacity-icon">{#if capacity.image}<img src={capacity.image} alt="" />{/if}</span>
            <span class="forge-capacity-name">{#if capacity.name?.trim()}{capacity.name}{:else}<span class="forge-unnamed">Sans nom</span>{/if}</span>
            <span class="code-badge {codeClass(capacity.code)}" title={codeLabel(capacity.code)}>{capacity.code ?? '—'}{#if overRank(capacity.code)} ⚠{/if}</span>
            {#if capacity.usage}<span class="forge-capacity-usage">{capacity.usage}</span>{/if}
            {#if capacity.damage?.length}<span class="forge-capacity-stat">{capacity.damage.map(component => `${component.value} ${component.mode}`).join(' + ')}</span>{/if}
            {#if capacity.save}<span class="forge-capacity-stat">DC {capacity.save.dc}</span>{/if}
            <span class="forge-section-chevron" aria-hidden="true"></span>
          </button>
          {#if open[index]}
            <div class="forge-capacity-body">
              <div class="forge-grid forge-grid-capacity">
                <Field sheet={npc} {update} {schema} path={`capacities.${index}.name`} label="Nom" {readonly} />
                <label class="forge-field"><span class="forge-field-label">Code</span>
                  <select value={capacity.code ?? ''} disabled={readonly} onchange={event => write(index, item => { item.code = event.currentTarget.value || null; })}>
                    <option value="">—</option>{#each CODE_LIST as code}<option value={code} selected={capacity.code === code}>{code} · {CAPACITY_CODES[code].family}{code === 'AT' ? '' : ` ${code.slice(1)}`} (coût {CAPACITY_CODES[code].cost})</option>{/each}
                  </select>
                </label>
                <label class="forge-field"><span class="forge-field-label">Usage</span>
                  <select value={capacity.usage ?? 'Action'} disabled={readonly} onchange={event => write(index, item => { item.usage = event.currentTarget.value; })}>
                    {#each NPC_USAGES as usage}<option value={usage} selected={(capacity.usage ?? 'Action') === usage}>{usage}</option>{/each}
                    {#if capacity.usage && !NPC_USAGES.includes(capacity.usage)}<option value={capacity.usage}>{capacity.usage}</option>{/if}
                  </select>
                </label>
                <label class="forge-field forge-check">
                  <input type="checkbox" checked={capacity.concentration === true} disabled={readonly} onchange={event => update(`capacities.${index}.concentration`, event.currentTarget.checked)} /><span>Concentration</span>
                </label>
                <Field sheet={npc} {update} {schema} path={`capacities.${index}.portee`} label="Portée" compact placeholder="3 m, 18 m" {readonly} />
              </div>

              {#if offensive.defined}
                {@const balance = capacityBalance(npc, capacity)}
                {@const retained = effectiveNature(capacity)}
                {@const category = expectedCategory(retained.nature.id, capacity.usage)}
                <p class="forge-balance forge-nature-line">
                  <span class="forge-optional">Nature : {retained.nature.label}{retained.inferred ? ' (déduite)' : ''}</span>
                  {#if !readonly}<button type="button" class="forge-action" onclick={() => { natureOpen = { ...natureOpen, [index]: !natureOpen[index] }; }}>{natureOpen[index] ? 'fermer' : 'modifier'}</button>{/if}
                  {#if natureOpen[index]}
                    <select class="forge-mini-select" aria-label="Nature de la capacité" value={capacity.nature ?? ''} disabled={readonly} onchange={event => write(index, item => { item.nature = event.currentTarget.value || null; })}>
                      <option value="">Automatique (déduite du texte)</option>{#each NATURES as nature}<option value={nature.id} selected={capacity.nature === nature.id}>{nature.label}</option>{/each}
                    </select>
                  {/if}
                </p>
                <p class="forge-balance">
                  <span class="forge-calc-mark" aria-hidden="true">ƒ</span>
                  {#if balance}
                    Budget {fmt(balance.unit)} × {balance.multiplier}{#if balance.share !== 1} × {Math.round(balance.share * 100)} %{/if} = <strong>{fmt(balance.theoretical)} d6</strong>
                    {#if balance.heal}→ soin de <strong>{balance.value} d6</strong> (coût double)
                    {:else if balance.share === 0}→ aucun dégât (contrôle lourd, protection ou utilitaire)
                    {:else if balance.mode === 'DB' && balance.value !== null}→ <strong>{balance.value} DB</strong> <span class="forge-optional">1 DB ≈ {fmt(balance.perDb)} d6 avec {balance.weapon?.nom}{balance.approx !== null ? ` ; ≈ ${fmt(balance.approx)} d6` : ''}</span>
                    {:else if balance.mode === 'DB'}→ DB sans arme exploitable
                    {:else if balance.value !== null}→ <strong>{balance.value} VB</strong>
                    {/if}
                    {#if !readonly && !balance.heal && balance.share > 0 && balance.value !== null && capacity.damage?.[0] && capacity.damage[0].value !== balance.value}<button type="button" class="forge-action" onclick={() => setDamage(index, 0, 'value', balance.value)}>↻ Appliquer</button>{/if}
                  {:else}Budget indisponible : code ou budget unitaire de la ressource manquant.{/if}
                  {#if category && capacity.code && capacity.code !== 'AT' && !capacity.code.startsWith(category)}<span class="forge-balance-warn">⚠ nature → {category}</span>{/if}
                </p>
              {/if}
              <div class="forge-damage">
                <span class="forge-field-label">Dégâts</span>
                {#each capacity.damage ?? [] as component, position (position)}
                  <div class="forge-damage-row">
                    <select class="forge-mini-select" value={component.mode} disabled={readonly} onchange={event => setDamage(index, position, 'mode', event.currentTarget.value)}>{#each DAMAGE_MODES as [id, label]}<option value={id} selected={component.mode === id}>{label}</option>{/each}</select>
                    <input class="forge-mini-input" inputmode="decimal" value={component.value ?? ''} disabled={readonly} oninput={event => { const value = Number(String(event.currentTarget.value).replace(',', '.')); if (Number.isFinite(value)) setDamage(index, position, 'value', value); }} aria-label="Valeur" />
                    {#if component.mode === 'DB'}
                      <select class="forge-mini-select" value={component.weaponId ?? ''} disabled={readonly} onchange={event => setDamage(index, position, 'weaponId', event.currentTarget.value)} aria-label="Arme"><option value="">arme…</option>{#each weapons as weapon}<option value={weapon.id} selected={component.weaponId === weapon.id}>{weapon.nom}</option>{/each}</select>
                    {:else}
                      <input class="forge-mini-input" list="forge-damage-types" value={component.damageType ?? ''} disabled={readonly} oninput={event => setDamage(index, position, 'damageType', event.currentTarget.value)} placeholder="type" aria-label="Type de dégâts" />
                    {/if}
                    {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer" onclick={() => removeDamage(index, position)}>×</button>{/if}
                  </div>
                {/each}
                {#if !readonly}<button type="button" class="forge-action" onclick={() => addDamage(index)}>+ Composante</button>{/if}
              </div>

              <div class="forge-damage">
                <span class="forge-field-label">Sauvegarde {#if !readonly}<button type="button" class="forge-action" onclick={() => toggleSave(index)}>{capacity.save ? 'Retirer' : '+ Ajouter'}</button>{/if}</span>
                {#if capacity.save}
                  <div class="forge-damage-row">
                    <select class="forge-mini-select" value={capacity.save.skill ?? ''} disabled={readonly} onchange={event => write(index, item => { item.save.skill = event.currentTarget.value; })}>{#each NPC_SKILLS as skill}<option value={skill} selected={capacity.save.skill === skill}>{skill}</option>{/each}</select>
                    <input class="forge-mini-input" inputmode="numeric" value={capacity.save.dc ?? ''} disabled={readonly} oninput={event => { const value = Number(event.currentTarget.value); if (Number.isFinite(value)) write(index, item => { item.save.dc = value; }); }} aria-label="DC" placeholder="DC" />
                    {#if expectedDc(npc, capacity) !== null && capacity.save.dc !== expectedDc(npc, capacity)}<span class="forge-cost-calc"><span class="forge-calc-mark">ƒ</span>{expectedDc(npc, capacity)}{#if !readonly}<button type="button" class="forge-action" title="DC = valeur de la caractéristique associée" onclick={() => write(index, item => { item.save.dc = expectedDc(npc, capacity); })}>↻</button>{/if}</span>{/if}
                    <input class="forge-mini-input is-wide" list="forge-save-effects" value={capacity.save.effectOnSuccess ?? ''} disabled={readonly} oninput={event => write(index, item => { item.save.effectOnSuccess = event.currentTarget.value; })} placeholder="Effet en cas de réussite" aria-label="Effet en cas de réussite" />
                  </div>
                {/if}
              </div>

              {#if /réaction/i.test(capacity.usage ?? '')}
                <Field sheet={npc} {update} {schema} path={`capacities.${index}.trigger`} label="Déclencheur" list="forge-triggers" compact {readonly} placeholder="Une attaque cible la créature." />
              {/if}
              <Field sheet={npc} {update} {schema} path={`capacities.${index}.description`} label="Description" multiline rows={3} {readonly} placeholder="Xd10 + N [type], portée ou zone, effet ou condition. Toute condition inventée doit être décrite." />
              <div class="forge-capacity-foot">
                <div class="forge-image-tools">
                  <span class="forge-image-thumb">{#if capacity.image}<img src={capacity.image} alt="" />{/if}</span>
                  {#if !readonly}
                    <button type="button" class="forge-action" onclick={() => openPicto(index)}>Pictogramme…</button>
                    <label class="forge-action">Image…<input type="file" accept="image/*" hidden onchange={event => uploadImage(event, `capacities.${index}.image`)} /></label>
                    {#if capacity.image}<button type="button" class="forge-action" onclick={() => update(`capacities.${index}.image`, '')}>Retirer</button>{/if}
                  {/if}
                </div>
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
  {:else}<p class="forge-group-note">Aucune capacité. Commencez par l'attaque de base (AT).</p>{/if}
</div>

<PictoPicker bind:this={picker} onpick={({ image }) => { if (pictoTarget) update(pictoTarget, image); }} />
<datalist id="forge-damage-types">{#each vocab.damageTypes as type}<option value={type}></option>{/each}</datalist>
<datalist id="forge-save-effects">{#each vocab.saveEffects as effect}<option value={effect}></option>{/each}</datalist>
<datalist id="forge-triggers">{#each vocab.triggers.slice(0, 6) as trigger}<option value={trigger}></option>{/each}</datalist>
