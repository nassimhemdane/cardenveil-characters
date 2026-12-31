<script>
  let { label, value, onchange, min = -Infinity, max = Infinity, step = 1, format = String } = $props();
</script>
<div class="phone-stepper" role="group" aria-label={label}>
  <span>{label}</span>
  <button aria-label={`${label} : diminuer`} disabled={value <= min} onclick={() => onchange(Math.max(min, value - step))}>−</button>
  <output>{format(value)}</output>
  <button aria-label={`${label} : augmenter`} disabled={value >= max} onclick={() => onchange(Math.min(max, value + step))}>+</button>
</div>
