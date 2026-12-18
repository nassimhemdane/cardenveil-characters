<script>
  import { initials } from './format.js';
  let { src = '', name = '', size = 'md' } = $props();
  let broken = $state(false);
  $effect(() => { src; broken = false; });
</script>

<span class="forge-portrait" data-size={size} aria-hidden="true">
  {#if src && !broken}
    <img {src} alt="" loading="lazy" onerror={() => (broken = true)} />
  {:else if initials(name)}
    <span class="forge-portrait-initials">{initials(name)}</span>
  {/if}
</span>
