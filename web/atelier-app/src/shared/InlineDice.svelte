<script>
 import {tick} from 'svelte';
 import DiceOverlay from '../DiceOverlay.svelte';
 import {roll3D} from '../diceService.js';
 let {result=null,enabled=false,sound=false,volume=.35}=$props();let last=null,host;
 $effect(()=>{const request=result;if(enabled&&request?.rolls?.length&&request!==last){last=request;tick().then(()=>roll3D({...request,sound,volume})).catch(()=>{});}});
 $effect(()=>{const enabledSound=sound,currentVolume=volume;host?.querySelector('iframe')?.contentWindow?.postMessage({type:'cardenveil-dice-audio',enabled:enabledSound,volume:currentVolume},location.origin);});
</script>
<div bind:this={host}>{#if enabled}<DiceOverlay embedded={true}/>{/if}</div>
