<script>
  import { onMount } from 'svelte';
  import { X } from '@lucide/svelte';
  import { openLayer } from './phoneMode.js';
  let { title, onclose, children } = $props();
  // Keyboard and screen readers go back to the button that opened the panel.
  const focus = node => { const opener = document.activeElement; node.focus({ preventScroll: true }); return { destroy: () => opener?.isConnected && opener.focus({ preventScroll: true }) }; };
  onMount(() => openLayer(() => onclose()));
</script>
<svelte:window onkeydown={e => e.key === 'Escape' && onclose()} />
<div class="phone-backdrop" role="presentation" onclick={e => e.target === e.currentTarget && onclose()}>
  <div class="phone-bottom-sheet" role="dialog" aria-modal="true" aria-label={title} tabindex="-1" use:focus>
    <header><strong>{title}</strong><button class="phone-icon" aria-label="Fermer" onclick={onclose}><X size={20} /></button></header>
    <div class="phone-sheet-body">{@render children()}</div>
  </div>
</div>
