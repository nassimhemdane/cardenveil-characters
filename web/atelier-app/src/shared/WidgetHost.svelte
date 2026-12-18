<script>
 let {component,model}=$props();
 export function update(next){model=next;}
</script>
<svelte:component this={component} {...model}/>
