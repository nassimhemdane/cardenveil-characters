<script>
 import {CAMILLE_ABILITIES,MONSTER_ABILITIES,SENTINEL_ABILITIES,UNIVERSAL} from './rules.js';
 let {settings=$bindable(),onpreview=()=>{},onclear=()=>{},diagnostics=()=>({})}=$props();
 let lab=$state(false),demo=$state('attack'),outcome=$state('hit');
 function set(key,value){settings={...settings,[key]:value};if(key==='profile'&&value==='off')onclear();}
 const demos=[...UNIVERSAL.filter(v=>!v.unavailable),...CAMILLE_ABILITIES,...MONSTER_ABILITIES,...SENTINEL_ABILITIES,{id:'totem',name:'A Murder of Crows'},{id:'intervene',name:'Initiative'},{id:'opportunity',name:'Opportunité'},{id:'fate',name:'Déviation réactive'}].filter((v,i,a)=>a.findIndex(w=>w.id===v.id)===i);
</script>
<fieldset class="juice-settings"><legend>Impact et sons</legend>
 <label>Intensité<select data-juice="profile" value={settings.profile} onchange={e=>set('profile',e.currentTarget.value)}><option value="off">Désactivée</option><option value="subtle">Sobre</option><option value="normal">Normal</option><option value="intense">Intense</option></select></label>
 <label><input data-juice="mute" type="checkbox" checked={settings.mute} onchange={e=>set('mute',e.currentTarget.checked)}> Couper tous les sons</label>
 {#each [['master','Volume général'],['effects','Effets sonores'],['ui','Interface et cartes'],['ambience','Ambiance du temple']] as [key,title]}<label>{title}<input data-juice={key} type="range" min="0" max="1" step="0.05" value={settings[key]} oninput={e=>set(key,Number(e.currentTarget.value))}><small>{Math.round(settings[key]*100)} %</small></label>{/each}
 <label><input data-juice="shake" type="checkbox" checked={settings.shake} onchange={e=>set('shake',e.currentTarget.checked)}> Impulsion de caméra</label>
 <label><input data-juice="hitstop" type="checkbox" checked={settings.hitstop} onchange={e=>set('hitstop',e.currentTarget.checked)}> Micro-arrêt des gros impacts</label>
 <label>Violence<select data-juice="blood" value={settings.blood} onchange={e=>set('blood',e.currentTarget.value)}><option value="off">Sans sang</option><option value="normal">Sang discret</option><option value="strong">Sang marqué et morts brutales</option></select></label>
 <small>Les animations réduites désactivent les secousses et déformations. Aucun flash plein écran. Pas de musique ni de paroles.</small>
 <button class="juice-lab-toggle" aria-expanded={lab} onclick={()=>lab=!lab}>Banc d’essai des effets</button>
 {#if lab}<div class="juice-lab"><strong>Aperçu · aucune ressource modifiée</strong><label>Signature<select data-juice="demo" bind:value={demo}>{#each demos as a}<option value={a.id}>{a.name}</option>{/each}</select></label><label>Résultat<select data-juice="outcome" bind:value={outcome}><option value="hit">Impact</option><option value="critical">Critique</option><option value="miss">Raté</option><option value="parry">Parade</option></select></label><button data-juice="preview" onclick={()=>onpreview(demo,outcome)}>Jouer l’aperçu</button><button onclick={onclear}>Arrêter les effets</button><small>Audio : {diagnostics().state} · sons actifs : {diagnostics().active}</small></div>{/if}
</fieldset>
