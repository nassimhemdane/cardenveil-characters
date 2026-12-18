<script>
  // Texte d'explication, affiché seulement en mode tutoriel. Sobre : un filet, pas d'icône.
  import { prefs } from '../store/prefs.svelte.js';
  let { title = '', children, compact = false } = $props();
</script>

{#if prefs.tutorial}
  <aside class="forge-tip" class:is-compact={compact}>
    {#if title}<strong class="forge-tip-title">{title}</strong>{/if}
    {@render children()}
  </aside>
{/if}
