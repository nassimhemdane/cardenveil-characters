<script>
  // Confirmation des actions importantes, sur le <dialog> natif déjà stylé par le site.
  let dialog;
  let options = $state({ title: '', message: '', confirmLabel: 'Confirmer', danger: false });
  let resolver = null;

  export function ask(next) {
    options = { confirmLabel: 'Confirmer', danger: false, ...next };
    dialog.showModal();
    return new Promise(resolve => { resolver = resolve; });
  }

  function close(result) {
    resolver?.(result);
    resolver = null;
    if (dialog.open) dialog.close();
  }
</script>

<dialog bind:this={dialog} class="forge-confirm" aria-labelledby="forge-confirm-title" onclose={() => close(false)}>
  <form method="dialog" onsubmit={event => { event.preventDefault(); close(true); }}>
    <h2 id="forge-confirm-title">{options.title}</h2>
    <p>{options.message}</p>
    <div class="forge-confirm-actions">
      <button type="button" class="button" onclick={() => close(false)}>Annuler</button>
      <button type="submit" class="button primary" class:forge-danger={options.danger}>{options.confirmLabel}</button>
    </div>
  </form>
</dialog>
