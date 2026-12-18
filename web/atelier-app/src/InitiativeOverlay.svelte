<script>
  import FloatingPanel from './FloatingPanel.svelte';
  let { onclose, top = 80 } = $props();
  let folded = $state(false);
</script>

<div class="initiative-host" style={`--initiative-top:${top}px`}><FloatingPanel id="initiative-player-panel" class="initiative-overlay" title="Initiative" bind:folded {onclose} movable={true} resizable={true} persistKey="cardenveil-initiative-panel"><iframe title="Vue joueurs Initiative" src="/initiative/player.html?encounter=local&embed=1"></iframe></FloatingPanel></div>

<style>
  .initiative-host{position:fixed;inset:0;pointer-events:none;z-index:70}.initiative-host :global(.initiative-overlay){left:72px;top:var(--initiative-top);width:min(540px,calc(100vw - 88px));max-height:calc(100dvh - var(--initiative-top) - 16px)}
  iframe{display:block;width:100%;height:500px;max-height:calc(100dvh - var(--initiative-top) - 64px);border:0}
  @media(max-width:600px){.initiative-host :global(.initiative-overlay){left:12px;top:calc(var(--initiative-top) + 56px);width:calc(100vw - 24px);max-height:calc(100dvh - var(--initiative-top) - 72px)}}
</style>
