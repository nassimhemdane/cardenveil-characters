<script>
  // Cadre commun d'une section du builder : numéro, titre, repli, contenu.
  let { section, index, aside, children } = $props();
  let open = $state(true);
  const bodyId = $derived(`forge-section-${section.id}-body`);
</script>

<section class="forge-section" id={`section-${section.id}`} data-section={section.id} data-ready={section.ready ? 'true' : 'false'} aria-labelledby={`forge-section-${section.id}-title`}>
  <header class="forge-section-head">
    <button type="button" class="forge-section-toggle" aria-expanded={open} aria-controls={bodyId} onclick={() => (open = !open)}>
      <span class="forge-section-number">{index + 1}</span>
      <h2 id={`forge-section-${section.id}-title`}>{section.label}</h2>
      <span class="forge-section-chevron" aria-hidden="true"></span>
    </button>
    {#if aside}<div class="forge-section-aside">{@render aside()}</div>{/if}
  </header>
  <div class="forge-section-body" id={bodyId} hidden={!open}>
    {@render children()}
  </div>
</section>
