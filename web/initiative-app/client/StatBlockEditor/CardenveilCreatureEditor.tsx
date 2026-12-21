import { Field, FieldArray, FormikProps } from "formik";
import * as React from "react";
import { CardenveilAbility } from "../../common/CardenveilCreature";

const NumberField = ({ label, name }: { label: string; name: string }) =>
  <label className="c-text-field inline"><div className="label">{label}</div><Field type="number" name={name} /></label>;
const TextField = ({ label, name }: { label: string; name: string }) =>
  <label className="c-text-field inline"><div className="label">{label}</div><Field type="text" name={name} /></label>;
const StringListField = ({ label, name }: { label: string; name: string }) =>
  <Field name={name}>{({ field, form }) => <label className="c-text-field inline"><div className="label">{label}</div>
    <input type="text" value={Array.isArray(field.value) ? field.value.join(", ") : field.value || ""}
      onChange={event => form.setFieldValue(name, event.target.value.split(",").map(value => value.trim()).filter(Boolean))} />
  </label>}</Field>;
const NumberListField = ({ label, name }: { label: string; name: string }) =>
  <Field name={name}>{({ field, form }) => <label className="c-text-field inline"><div className="label">{label}</div>
    <input type="text" value={Array.isArray(field.value) ? field.value.join(" × ") : field.value || ""}
      onChange={event => form.setFieldValue(name, event.target.value.split(/[×,x]/).map(value => Number(value.trim())).filter(Number.isFinite))} />
  </label>}</Field>;

const defaultAbility = (index: number): CardenveilAbility => ({
  id: `capacity-${Date.now()}-${index}`, name: "Nouvelle capacité", description: "",
  actionType: "action", tier: 1, target: "unique", multiplier: 1, fixedBonus: 0,
  roll: { missThreshold: 1, criticalThreshold: 20, exploding: false }
});

// Compression automatique : réduit à 512 px de côté, puis baisse la qualité jusqu'à ~250 Ko.
async function compressPortrait(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const encode = (quality: number) => {
    const webp = canvas.toDataURL("image/webp", quality);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
  };
  let best = encode(0.86);
  for (const quality of [0.78, 0.7, 0.6, 0.5]) {
    if (best.length * 0.75 <= 250 * 1024) break;
    best = encode(quality);
  }
  return best;
}

function PortraitDropField({ api }: { api: FormikProps<any> }) {
  const setFile = async (file?: File) => {
    if (!file || !file.type.startsWith("image/")) return;
    const image = await compressPortrait(file).catch(() => "");
    if (!image) return;
    api.setFieldValue("ImageURL", image);
    api.setFieldValue("Cardenveil.identity.portrait", image);
  };
  return <div className="c-cardenveil-editor__portrait" tabIndex={0}
    onDragOver={event => event.preventDefault()}
    onDrop={event => { event.preventDefault(); setFile(event.dataTransfer.files[0]); }}
    onPaste={event => setFile(Array.from(event.clipboardData.files).find(file => file.type.startsWith("image/")))}>
    {api.values.ImageURL ? <img src={api.values.ImageURL} alt="Portrait" /> : <span>Déposez ou collez une image ici</span>}
    <label>Choisir une image<input type="file" accept="image/*" onChange={event => setFile(event.target.files?.[0])} /></label>
  </div>;
}

function ResourcesEditor({ api, resources }: { api: FormikProps<any>; resources: Record<string, { current: number; maximum: number }> }) {
  const setResources = (next: Record<string, { current: number; maximum: number }>) =>
    api.setFieldValue("Cardenveil.combat.resources", next);
  const rename = (oldName: string, newName: string) => {
    if (!newName || newName === oldName || resources[newName]) return;
    const next = { ...resources, [newName]: resources[oldName] };
    delete next[oldName]; setResources(next);
  };
  const update = (name: string, key: "current" | "maximum", value: number) => setResources({
    ...resources, [name]: { ...resources[name], [key]: Number.isFinite(value) ? value : 0 }
  });
  return <div className="c-cardenveil-editor__resources">
    {Object.entries(resources || {}).map(([name, resource]) => <div key={name}>
      <input aria-label="Nom de ressource" defaultValue={name} onBlur={event => rename(name, event.target.value.trim())} />
      <label>Actuelle <input type="number" value={resource.current} onChange={event => update(name, "current", Number(event.target.value))} /></label>
      <label>Maximum <input type="number" value={resource.maximum} onChange={event => update(name, "maximum", Number(event.target.value))} /></label>
      <button type="button" onClick={() => { const next = { ...resources }; delete next[name]; setResources(next); }}>Supprimer</button>
    </div>)}
    <button type="button" onClick={() => {
      let index = Object.keys(resources || {}).length + 1;
      while (resources[`Ressource ${index}`]) index++;
      setResources({ ...resources, [`Ressource ${index}`]: { current: 1, maximum: 1 } });
    }}>Ajouter une ressource</button>
  </div>;
}

export function CardenveilCreatureEditor({ api }: { api: FormikProps<any> }) {
  const creature = api.values.Cardenveil;
  return <div className="c-cardenveil-editor">
    <PortraitDropField api={api} />
    <h2>Fiche de créature Cardenveil</h2>
    <section className="c-cardenveil-editor__versioning">
      <strong>Version {creature.library?.version || 0}</strong>
      <label><Field type="checkbox" name="Cardenveil.library.isTemplate" /> Modèle réutilisable</label>
      {creature.library?.revisions?.length > 0 && <details><summary>Révisions ({creature.library.revisions.length})</summary>
        {creature.library.revisions.map((revision, index) => <button type="button" key={`${revision.version}-${index}`}
          onClick={() => api.setFieldValue("Cardenveil", {
            ...revision.snapshot,
            library: { ...creature.library }
          })}>Restaurer le contenu v{revision.version}</button>)}
      </details>}
    </section>
    <div className="c-cardenveil-editor__grid">
      <TextField label="Description" name="Cardenveil.identity.description" />
      <TextField label="Philosophie de combat (vide = Neutre)" name="Cardenveil.identity.combatPhilosophy" />
      <TextField label="Type" name="Cardenveil.identity.type" />
      <TextField label="Taille" name="Cardenveil.identity.size" />
      <TextField label="Faction" name="Cardenveil.identity.faction" />
      <label className="c-text-field inline"><div className="label">Catégorie</div><Field component="select" name="Cardenveil.identity.category">
        <option value="standard">Standard</option><option value="essaim-mineur">Essaim mineur</option>
        <option value="essaim-majeur">Essaim majeur</option><option value="boss">Boss</option>
        <option value="personnalisee">Personnalisée</option>
      </Field></label>
      <NumberField label="Puissance indicative" name="Cardenveil.identity.powerLevel" />
      <TextField label="Notes MJ" name="Cardenveil.identity.gmNotes" />
      <StringListField label="Tags" name="Cardenveil.identity.tags" />
    </div>
    <h3>Caractéristiques</h3>
    <div className="c-cardenveil-editor__stats">{["force", "agilite", "esprit", "social"].map(stat => <div key={stat}>
      <NumberField label={stat} name={`Cardenveil.stats.${stat}.score`} />
      <NumberField label="Surcharge du modificateur" name={`Cardenveil.stats.${stat}.overrideModifier`} />
    </div>)}</div>
    <h3>Combat</h3>
    <div className="c-cardenveil-editor__grid">
      <NumberField label="PV maximum" name="Cardenveil.combat.hp.maximum" />
      <NumberField label="PV actuels" name="Cardenveil.combat.hp.current" />
      <NumberField label="PV temporaires" name="Cardenveil.combat.hp.temporary" />
      <NumberField label="Armure passive" name="Cardenveil.combat.passiveArmor" />
      <NumberField label="Parade" name="Cardenveil.combat.parade" />
      <NumberField label="Déflexion" name="Cardenveil.combat.deflection" />
      <NumberField label="Mouvement (m)" name="Cardenveil.combat.speed" />
      <NumberField label="Initiative" name="Cardenveil.combat.initiative" />
      <NumberField label="Zone de contrôle (m)" name="Cardenveil.combat.controlZone" />
      <NumberField label="Seuil MISS" name="Cardenveil.combat.missThreshold" />
      <NumberField label="Seuil CRIT" name="Cardenveil.combat.criticalThreshold" />
      <NumberField label="Ruptures légendaires" name="Cardenveil.combat.legendaryBreaks.maximum" />
      <TextField label="Activation de la rupture légendaire" name="Cardenveil.combat.legendaryBreaks.activation" />
      <NumberField label="Actions légendaires" name="Cardenveil.combat.legendaryActions.maximum" />
      <StringListField label="Résistances" name="Cardenveil.combat.resistances" />
      <StringListField label="Résistances majeures" name="Cardenveil.combat.majorResistances" />
      <StringListField label="Résistances mineures" name="Cardenveil.combat.minorResistances" />
      <StringListField label="Immunités" name="Cardenveil.combat.immunities" />
      <StringListField label="Vulnérabilités" name="Cardenveil.combat.vulnerabilities" />
      <StringListField label="Traits passifs" name="Cardenveil.combat.passiveTraits" />
    </div>
    <h3>Économie d’action initiale</h3>
    <div className="c-cardenveil-editor__grid">
      <NumberField label="Actions" name="Cardenveil.actionEconomy.maximum.action" />
      <NumberField label="Actions bonus" name="Cardenveil.actionEconomy.maximum.bonusAction" />
      <NumberField label="Réactions" name="Cardenveil.actionEconomy.maximum.reaction" />
      <NumberField label="Utilisations du mouvement" name="Cardenveil.actionEconomy.maximum.movementUses" />
    </div>
    <h3>Ressources personnalisées</h3>
    <ResourcesEditor api={api} resources={creature.combat.resources || {}} />
    <h3>Sauvegardes et compétences</h3>
    <div className="c-cardenveil-editor__grid">{Object.keys(creature.skills || {}).map(skill => <div key={skill}>
      <label><Field type="checkbox" name={`Cardenveil.skills.${skill}.trained`} /> {skill}</label>
      <NumberField label="Bonus manuel" name={`Cardenveil.skills.${skill}.overrideBonus`} />
    </div>)}</div>
    <h3>Traits et actions</h3>
    <FieldArray name="Cardenveil.abilities" render={helpers => <>
      {(creature.abilities || []).map((ability: CardenveilAbility, index: number) => {
        const prefix = `Cardenveil.abilities[${index}]`;
        return <article className="c-cardenveil-editor__ability" key={ability.id}>
          <header><strong>{ability.name || `Capacité ${index + 1}`}</strong><button type="button" onClick={() => helpers.remove(index)}>Supprimer</button></header>
          <div className="c-cardenveil-editor__grid">
            <TextField label="Nom" name={`${prefix}.name`} />
            <TextField label="Illustration" name={`${prefix}.image`} />
            <TextField label="Catégorie" name={`${prefix}.category`} />
            <label className="c-text-field inline"><div className="label">Type d'action</div><Field component="select" name={`${prefix}.actionType`}>
              {["action", "bonus", "reaction", "legendaire", "passive", "automatique", "environnementale", "antre"].map(value => <option key={value} value={value}>{value}</option>)}
            </Field></label>
            <label className="c-text-field inline"><div className="label">Cible</div><Field component="select" name={`${prefix}.target`}>
              {["unique", "multiple", "aoe", "soi", "allies", "environnement"].map(value => <option key={value} value={value}>{value}</option>)}
            </Field></label>
            <TextField label="Formule" name={`${prefix}.formula`} />
            <label className="c-text-field inline"><div className="label">Caractéristique associée</div><Field component="select" name={`${prefix}.associatedStat`}>
              <option value="">Aucune</option>
              <option value="force">Force</option>
              <option value="agilite">Agilité</option>
              <option value="esprit">Esprit</option>
              <option value="social">Social</option>
            </Field></label>
            <TextField label="Type de dégâts" name={`${prefix}.damageType`} />
            <NumberField label="Portée (m)" name={`${prefix}.rangeMeters`} />
            <NumberField label="Bonus fixe" name={`${prefix}.fixedBonus`} />
            <NumberField label="Multiplicateur" name={`${prefix}.multiplier`} />
            {ability.target === "aoe" && <><TextField label="Forme de zone" name={`${prefix}.area.shape`} /><NumberListField label="Dimensions en mètres" name={`${prefix}.area.dimensionsMeters`} /></>}
            {ability.target !== "aoe" && <><NumberField label="MISS" name={`${prefix}.roll.missThreshold`} /><NumberField label="CRIT" name={`${prefix}.roll.criticalThreshold`} /></>}
            <label><Field type="checkbox" name={`${prefix}.roll.exploding`} /> Dé explosif (ou décorateur [explosif] dans la description)</label>
            <NumberField label="Avantage" name={`${prefix}.roll.advantage`} />
            <NumberField label="Désavantage" name={`${prefix}.roll.disadvantage`} />
            <NumberField label="Usages maximum" name={`${prefix}.limitedUses.maximum`} />
            <NumberField label="Usages actuels" name={`${prefix}.limitedUses.current`} />
            <label className="c-text-field inline"><div className="label">Recharge</div><Field component="select" name={`${prefix}.limitedUses.recharge`}>
              <option value="manual">Manuelle</option>
              <option value="turn">Début du tour effectif</option>
              <option value="round">Début du round global</option>
              <option value="encounter">Début de la rencontre</option>
            </Field></label>
            <TextField label="Sauvegarde" name={`${prefix}.save.skill`} />
            <NumberField label="DC" name={`${prefix}.save.dc`} />
            <TextField label="Effet en réussite" name={`${prefix}.save.success`} />
            <TextField label="Effet en échec" name={`${prefix}.save.failure`} />
            <TextField label="Ressource consommée" name={`${prefix}.resourceName`} />
            <NumberField label="Coût en ressource" name={`${prefix}.resourceAmount`} />
            <NumberField label="Déclencheur · round" name={`${prefix}.trigger.round`} />
            <NumberField label="Déclencheur · PV % max" name={`${prefix}.trigger.hpPercentAtMost`} />
            <TextField label="Déclencheur · condition" name={`${prefix}.trigger.condition`} />
            <TextField label="Déclencheur · événement" name={`${prefix}.trigger.event`} />
            <label><Field type="checkbox" name={`${prefix}.trigger.confirmed`} /> Déclencheur événementiel validé par le MJ</label>
            <StringListField label="Conditions appliquées" name={`${prefix}.conditions`} />
            <TextField label="Durée" name={`${prefix}.duration`} />
            <label><Field type="checkbox" name={`${prefix}.concentration`} /> Concentration</label>
          </div>
          <label className="c-statblock-editor__text"><span className="c-statblock-editor__label">Description</span><Field component="textarea" name={`${prefix}.description`} /></label>
        </article>;
      })}
      <button type="button" onClick={() => helpers.push(defaultAbility(creature.abilities?.length || 0))}>Ajouter une capacité</button>
    </>} />
    <h3>Effets et conditions initiaux</h3>
    <FieldArray name="Cardenveil.effects" render={helpers => <>
      {(creature.effects || []).map((effect, index) => <article className="c-cardenveil-editor__ability" key={effect.id}>
        <div className="c-cardenveil-editor__grid">
          <TextField label="Nom" name={`Cardenveil.effects[${index}].name`} />
          <TextField label="Description" name={`Cardenveil.effects[${index}].description`} />
          <label className="c-text-field inline"><div className="label">Catégorie</div><Field component="select" name={`Cardenveil.effects[${index}].category`}>
            {["condition", "elementaire", "buff", "debuff", "personnalise"].map(value => <option key={value} value={value}>{value}</option>)}
          </Field></label>
          <NumberField label="Durée" name={`Cardenveil.effects[${index}].duration`} />
          <label className="c-text-field inline"><div className="label">Expiration</div><Field component="select" name={`Cardenveil.effects[${index}].expiration`}>
            <option value="target-turn">Prochain tour effectif de la cible</option>
            <option value="source-turn">Prochain tour effectif de la source</option>
            <option value="global-round">Round global</option><option value="manual">Manuelle</option>
          </Field></label>
          <TextField label="Sauvegarde ou action de fin" name={`Cardenveil.effects[${index}].saveOrAction`} />
          <label><Field type="checkbox" name={`Cardenveil.effects[${index}].concentration`} /> Concentration</label>
          <label><Field type="checkbox" name={`Cardenveil.effects[${index}].visibleToPlayers`} /> Visible aux joueurs</label>
        </div>
        <button type="button" onClick={() => helpers.remove(index)}>Supprimer</button>
      </article>)}
      <button type="button" onClick={() => helpers.push({ id: `effect-${Date.now()}`, name: "Nouvel effet", category: "condition", duration: 1, expiration: "target-turn", visibleToPlayers: true })}>Ajouter un effet</button>
    </>} />
    <h3>Phases de boss</h3>
    <FieldArray name="Cardenveil.bossPhases" render={helpers => <>
      {(creature.bossPhases || []).map((phase, index) => <article className="c-cardenveil-editor__ability" key={phase.id}>
        <TextField label="Nom" name={`Cardenveil.bossPhases[${index}].name`} />
        <TextField label="Description / modifications" name={`Cardenveil.bossPhases[${index}].description`} />
        <NumberField label="PV % maximum" name={`Cardenveil.bossPhases[${index}].hpPercentAtMost`} />
        <NumberField label="Round" name={`Cardenveil.bossPhases[${index}].round`} />
        <button type="button" onClick={() => helpers.remove(index)}>Supprimer</button>
      </article>)}
      <button type="button" onClick={() => helpers.push({ id: `phase-${Date.now()}`, name: "Nouvelle phase", description: "" })}>Ajouter une phase</button>
    </>} />
    <h3>Événements configurables</h3>
    <FieldArray name="Cardenveil.events" render={helpers => <>
      {(creature.events || []).map((event, index) => <article className="c-cardenveil-editor__ability" key={event.id}>
        <TextField label="Nom" name={`Cardenveil.events[${index}].name`} />
        <TextField label="Déclencheur" name={`Cardenveil.events[${index}].trigger`} />
        <TextField label="Description" name={`Cardenveil.events[${index}].description`} />
        <label><Field type="checkbox" name={`Cardenveil.events[${index}].ready`} /> Prêt à valider</label>
        <label><Field type="checkbox" name={`Cardenveil.events[${index}].confirmed`} /> Confirmé par le MJ</label>
        <button type="button" onClick={() => helpers.remove(index)}>Supprimer</button>
      </article>)}
      <button type="button" onClick={() => helpers.push({ id: `event-${Date.now()}`, name: "Nouvel événement", description: "", trigger: "", ready: false, confirmed: false })}>Ajouter un événement</button>
    </>} />
  </div>;
}
