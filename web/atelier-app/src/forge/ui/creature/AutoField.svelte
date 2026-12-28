<script>
  // Valeur calculée que l'on peut fixer à la main. La saisie n'est prise en compte qu'à la validation
  // (Entrée ou sortie du champ) : sinon le calcul réécrirait le champ pendant la frappe.
  // Vider le champ, ou ↺, rend la valeur au calcul.
  import { tick } from 'svelte';
  let { label, value, onset, automatic = false, manual = false, integer = false, readonly = false, note = '', placeholder = '' } = $props();
  let invalid = $state(false);
  const show = number => (number === null || number === undefined ? '' : String(number).replace('.', ','));

  async function commit(event) {
    const input = event.currentTarget;
    const raw = input.value.trim().replace(',', '.');
    const next = raw === '' ? null : Number(raw);
    invalid = next !== null && (!Number.isFinite(next) || next < 0 || (integer && !Number.isInteger(next)));
    if (invalid) return;
    if (next !== (value ?? null)) onset(next);
    await tick();
    input.value = show(value);
  }
</script>

<label class="forge-field is-compact forge-auto-field" class:is-invalid={invalid} data-manual={manual ? 'true' : undefined}>
  <span class="forge-field-label">{label}{#if note}<span class="forge-optional">{note}</span>{/if}</span>
  <span class="forge-auto-input">
    <input value={show(value)} onchange={commit} inputmode="decimal" autocomplete="off" {readonly} {placeholder} />
    {#if manual && !readonly}<button type="button" class="forge-action" title="Valeur fixée à la main : revenir au calcul" aria-label={`${label} : revenir au calcul`} onclick={() => onset(null)}>↺</button>
    {:else if automatic}<span class="forge-calc-mark" title="Valeur calculée ; saisissez un nombre pour la fixer">ƒ</span>{/if}
  </span>
  {#if invalid}<span class="forge-field-error" role="alert">Nombre {integer ? 'entier ' : ''}positif attendu : la saisie n'est pas enregistrée.</span>{/if}
</label>
