<script>
  import Stepper from './Stepper.svelte';
  import StatTiles from '../shared/StatTiles.svelte';
  import { STAT_LABELS, STAT_COLORS, SKILL_GROUPS, SKILL_LABELS, effectiveStats, computeDerived, statModifier, skillRollModifier, isDiceFormula } from '../vendor/characterSheet.js';
  let { sheet, roll, rollFlat, last } = $props();
  const DICE = [
    [4, '<polygon points="12,2 22,20 2,20"/>'], [6, '<rect x="3" y="3" width="18" height="18" rx="3"/>'],
    [8, '<polygon points="12,1 23,12 12,23 1,12"/>'], [10, '<polygon points="12,1 22,10 12,23 2,10"/>'],
    [12, '<polygon points="12,1 23,9 19,22 5,22 1,9"/>'], [20, '<polygon points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"/>'],
    [100, '<polygon points="15,2 21,10 15,22 9,10"/><polygon points="9,7 13,11 9,18 5,11" fill-opacity="0.5"/>'],
  ];
  const MAX_DICE = 100;
  let pool = $state({}), modifier = $state(0), keep = $state(''), mult = $state(1), rawStat = $state('esprit'), rawMod = $state(null);
  const signed = n => (n >= 0 ? `+${n}` : `${n}`);
  let stats = $derived(effectiveStats(sheet)), calc = $derived(computeDerived(sheet));
  let count = $derived(Object.values(pool).reduce((a, b) => a + b, 0));
  let formula = $derived(DICE.filter(([s]) => pool[s]).map(([s]) => `${pool[s]}d${s}`).join('+') + (count && modifier ? signed(modifier) : ''));
  let mod = $derived(rawMod ?? Math.max(0, statModifier(stats[rawStat])));
  let rawCount = $derived(Math.max(1, Math.round(mult * mod)));
  let customRolls = $derived((sheet.customRolls ?? []).filter(r => r?.formula && isDiceFormula(r.formula, stats)));
  function add(sides) { if (count < MAX_DICE) pool = { ...pool, [sides]: (pool[sides] ?? 0) + 1 }; }
  function clear() { pool = {}; modifier = 0; }
  const check = (label, bonus) => roll(label, `d20${signed(bonus)}`, { keep, zoomCrit: true });
</script>

<div class="phone-scroll">
  {#if last}<section class="phone-last" aria-live="polite"><div><small>{last.label} · {last.formula}{last.keep === 'high' ? ' · avantage' : last.keep === 'low' ? ' · désavantage' : ''}</small><strong>{last.total}</strong></div><button onclick={() => roll(last.label, last.request, { keep: last.keep, zoomCrit: last.zoomCrit })}>Relancer</button></section>{/if}
  <section class="phone-panel">
    <strong>Lancer libre</strong>
    <div class="phone-dice">
      {#each DICE as [sides, icon]}<button class:is-active={pool[sides]} aria-label={`Ajouter 1d${sides}`} onclick={() => add(sides)}><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">{@html icon}</svg><span>d{sides}</span>{#if pool[sides]}<b>{pool[sides]}</b>{/if}</button>{/each}
      <button class="phone-clear" disabled={!count && !modifier} onclick={clear}>Effacer</button>
    </div>
    <Stepper label="Modificateur" value={modifier} min={-50} max={50} format={signed} onchange={v => modifier = v} />
    <button class="phone-primary" disabled={!count} onclick={() => roll('Lancer libre', formula)}>{count ? `Lancer ${formula}` : 'Choisissez vos dés'}</button>
  </section>
  <section class="phone-panel">
    <strong>Tests de caractéristique et de compétence</strong>
    <div class="phone-segments" role="group" aria-label="Avantage">{#each [['low', 'Désavantage'], ['', 'Normal'], ['high', 'Avantage']] as [id, label]}<button aria-pressed={keep === id} onclick={() => keep = id}>{label}</button>{/each}</div>
    <StatTiles items={Object.keys(STAT_LABELS).map(key => ({ key, label: STAT_LABELS[key], value: stats[key] || '—', modifier: statModifier(stats[key]), expression: 'd20' }))} onroll={item => check(item.label, item.modifier)} />
    <div class="phone-row"><button onclick={() => check('Initiative', calc.initiative)}>Initiative {signed(calc.initiative)}</button><button onclick={() => check('Volonté', calc.volonte)}>Volonté {signed(calc.volonte)}</button></div>
    {#each SKILL_GROUPS as group}
      <div class="phone-skills" style={`--stat:${STAT_COLORS[group.stat]}`}>{#each group.skills as skill}{@const bonus = skillRollModifier(stats, skill, sheet.skills?.[skill])}<button onclick={() => check(SKILL_LABELS[skill] ?? skill, bonus)}><span>{SKILL_LABELS[skill] ?? skill}{#if sheet.skills?.[skill]?.trained}<i title="Maîtrisée"></i>{/if}</span><b>{signed(bonus)}</b></button>{/each}</div>
    {/each}
  </section>
  {#if customRolls.length}<section class="phone-panel"><strong>Lancers enregistrés</strong>{#each customRolls as r}<button class="phone-line" onclick={() => roll(r.name || r.formula, r.formula)}><span>{r.name || r.formula}</span><b>{r.formula}</b></button>{/each}</section>{/if}
  <section class="phone-panel">
    <strong>Valeur brute</strong>
    <div class="phone-segments" role="group" aria-label="Caractéristique">{#each Object.keys(STAT_LABELS) as key}<button aria-pressed={rawStat === key} onclick={() => { rawStat = key; rawMod = null; }}>{STAT_LABELS[key]}</button>{/each}</div>
    <Stepper label="Multiplicateur" value={mult} min={0.5} max={20} step={0.5} format={v => `×${v}`} onchange={v => mult = v} />
    <Stepper label={`Mod. ${STAT_LABELS[rawStat]}`} value={mod} min={0} max={20} onchange={v => rawMod = v} />
    <button class="phone-primary" onclick={() => rollFlat('Valeur brute', rawCount)}>Lancer {rawCount}d6</button>
  </section>
</div>
