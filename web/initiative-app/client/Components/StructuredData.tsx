import * as React from "react";
const labels: Record<string, string> = {
  identity: "Identité",
  nom: "Nom",
  name: "Nom",
  niveau: "Niveau",
  tier: "Tier",
  taille: "Taille",
  typeCreature: "Nature",
  stats: "Caractéristiques",
  force: "Force",
  agilite: "Agilité",
  esprit: "Esprit",
  social: "Social",
  derived: "Statistiques secondaires",
  pvMax: "PV maximum",
  mouvement: "Mouvement",
  initiative: "Initiative",
  zoneControle: "Zone de contrôle",
  seuilMiss: "Seuil de Miss",
  seuilCritique: "Critique",
  seuilPerception: "Perception",
  defense: "Défenses",
  armure: "Armure",
  parade: "Parade",
  resources: "Ressources",
  actions: "Actions",
  bonusActions: "Bonus Actions",
  reactions: "Réactions",
  weapons: "Armes",
  de: "Dé",
  caracteristique: "Caractéristique",
  bonusDegats: "Bonus X",
  typeArme: "Type d’arme",
  typeDegats: "Types de dégâts",
  proprietes: "Propriétés",
  capacities: "Capacités",
  usage: "Utilisation",
  code: "Code",
  cost: "Coût en cartes",
  color: "Couleur",
  total: "Total",
  resourceCost: "Coût en ressources",
  damage: "Dégâts",
  value: "Valeur",
  mode: "Mode",
  weaponId: "Arme",
  damageType: "Type de dégâts",
  passives: "Passifs",
  pioche: "Pioche",
  modesDeplacement: "Déplacements",
  sens: "Sens",
  traits: "Traits",
  effetsRegionaux: "Effets régionaux",
  directive: "Directive",
  prioritesCiblage: "Priorités",
  conditionsDefaite: "Condition de défaite",
  legendaryBreaks: "Ruptures légendaires",
  nombre: "Nombre",
  sacrificeSupplementaire: "Sacrifice supplémentaire",
  equipment: "Équipement",
  inventoryItems: "Objets du sac",
  scaling: "Caractéristique",
  quantite: "Quantité",
  equipped: "Équipé",
  armes: "Armes",
  autres: "Autres",
  deflexion: "Déflexion",
  loot: "Butin",
  feats: "Feats",
  narrative: "Profil narratif",
  abstract: "Profil abstrait",
  budgetOffensif: "Budget offensif",
  budgetVitalite: "Budget de vitalité",
  budgetCaracteristiques: "Budget des caractéristiques",
  equivalentPj: "Équivalent PJ",
  phases: "Phases",
  declencheur: "Déclencheur",
  modifications: "Modifications",
  capacitesDebloquees: "Capacités débloquées",
  capacitesDesactivees: "Capacités désactivées",
  skills: "Compétences",
  maitrisees: "Maîtrisées",
  concentration: "Concentration",
  trigger: "Déclencheur",
  save: "Sauvegarde",
  skill: "Compétence",
  effectOnSuccess: "Effet en cas de réussite",
  incantation: "Incantation",
  totem: "Totem",
  portrait: "Portrait",
  notes: "Notes",
  description: "Description",
  image: "Illustration",
  prepared: "Préparée",
  inventory: "Inventaire",
  tokens: "Jetons"
};
export const dataLabel = (key: string) =>
  labels[key] || key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
export function StructuredData({ value }: { value: any }) {
  if (value == null) return <span className="c-muted">Non renseigné</span>;
  if (typeof value !== "object")
    return (
      <span>
        {typeof value === "boolean" ? (value ? "Oui" : "Non") : String(value)}
      </span>
    );
  const entries = Array.isArray(value)
    ? value.map((item, index) => [String(index + 1), item])
    : Object.entries(value);
  if (!entries.length) return <span className="c-muted">Aucun</span>;
  return (
    <dl className="c-structured-data">
      {entries.map(([key, item]) => (
        <div key={key}>
          <dt>{dataLabel(key)}</dt>
          <dd>
            <StructuredData value={item} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
const numbers = new Set([
  "niveau",
  "tier",
  "pvMax",
  "mouvement",
  "initiative",
  "zoneControle",
  "seuilMiss",
  "seuilCritique",
  "seuilPerception",
  "actions",
  "bonusActions",
  "reactions",
  "nombre",
  "valeur",
  "de",
  "bonusDegats",
  "pioche",
  "force",
  "agilite",
  "esprit",
  "social",
  "armure",
  "deflexion",
  "parade",
  "total",
  "value",
  "equivalentPj",
  "budgetVitalite",
  "budgetCaracteristiques",
  "action",
  "bonusAction",
  "reaction",
  "global"
]);
export function StructuredEditor({
  value,
  onChange,
  path = "definition"
}: {
  value: any;
  onChange: (value: any) => void;
  path?: string;
}) {
  const field = path.split(".").pop();
  const [newKey, setNewKey] = React.useState("");
  const [newType, setNewType] = React.useState("text");
  if (Array.isArray(value))
    return (
      <div className="c-structured-editor-array">
        {value.map((item, index) => (
          <div className="c-array-item" key={index}>
            <StructuredEditor
              value={item}
              path={`${path}.${index}`}
              onChange={next =>
                onChange(value.map((old, i) => (i === index ? next : old)))
              }
            />
            <button
              type="button"
              aria-label={`Supprimer ${dataLabel(field)} ${index + 1}`}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            onChange([
              ...value,
              field === "weapons"
                ? {
                    nom: "Nouvelle arme",
                    de: null,
                    typeArme: "",
                    caracteristique: "force",
                    bonusDegats: 0
                  }
                : field === "capacities"
                ? {
                    name: "Nouvelle capacité",
                    description: "",
                    usage: "Action"
                  }
                : field === "phases"
                ? { nom: "Nouvelle phase", description: "" }
                : ""
            ])
          }
        >
          + Ajouter
        </button>
      </div>
    );
  if (value && typeof value === "object")
    return (
      <div className="c-structured-editor-object">
        {Object.entries(value).filter(([key])=>!["id","Id","schema","schemaVersion","templateId","weaponId","Version"].includes(key)).map(([key, item]) => (
          <div className="c-structured-editor-field" key={key}>
            {item && typeof item === "object" ? (
              <details>
                <summary>
                  {dataLabel(key)}{" "}
                  {Array.isArray(item) ? `· ${item.length}` : ""}
                </summary>
                <StructuredEditor
                  value={item}
                  path={`${path}.${key}`}
                  onChange={next => onChange({ ...value, [key]: next })}
                />
              </details>
            ) : (
              <label>
                <span>{dataLabel(key)}</span>
                <StructuredEditor
                  value={item}
                  path={`${path}.${key}`}
                  onChange={next => onChange({ ...value, [key]: next })}
                />
              </label>
            )}
          </div>
        ))}
        <div className="c-new-field">
          <input
            aria-label={`Nouveau champ ${path}`}
            placeholder="Champ supplémentaire"
            value={newKey}
            onChange={event => setNewKey(event.target.value)}
          />
          <select
            aria-label={`Type du nouveau champ ${path}`}
            value={newType}
            onChange={event => setNewType(event.target.value)}
          >
            <option value="text">Texte</option>
            <option value="number">Nombre</option>
            <option value="boolean">Oui / Non</option>
            <option value="object">Section</option>
            <option value="array">Liste</option>
            <option value="null">Non renseigné</option>
          </select>
          <button
            type="button"
            disabled={
              !newKey.trim() ||
              Object.prototype.hasOwnProperty.call(value, newKey.trim()) ||
              ["__proto__", "prototype", "constructor"].includes(newKey.trim())
            }
            onClick={() => {
              onChange({
                ...value,
                [newKey.trim()]: {
                  text: "",
                  number: 0,
                  boolean: false,
                  object: {},
                  array: [],
                  null: null
                }[newType]
              });
              setNewKey("");
            }}
          >
            + Champ
          </button>
        </div>
      </div>
    );
  if (value == null && ["totem", "save"].includes(field))
    return (
      <button
        type="button"
        onClick={() =>
          onChange(
            field === "save"
              ? { skill: "", effectOnSuccess: "" }
              : { nom: "", description: "" }
          )
        }
      >
        Renseigner
      </button>
    );
  if (typeof value === "boolean")
    return (
      <input
        type="checkbox"
        aria-label={dataLabel(field)}
        checked={value}
        onChange={event => onChange(event.target.checked)}
      />
    );
  if (["description", "notes", "conditionsDefaite"].includes(field))
    return (
      <textarea
        rows={3}
        aria-label={dataLabel(field)}
        value={value ?? ""}
        onChange={event => onChange(event.target.value)}
      />
    );
  const options: Record<string, string[]> = {
    usage: ["Action", "Bonus Action", "Réaction"],
    code: ["", "AT", "R1", "N1", "R2", "N2", "R3", "N3"],
    color: ["", "red", "black"],
    mode: ["DB", "VB", "FIXED"],
    caracteristique: ["force", "agilite", "esprit", "social"]
  };
  if (options[field])
    return (
      <select
        aria-label={dataLabel(field)}
        value={value ?? ""}
        onChange={event =>
          onChange(
            event.target.value === "" && field === "color"
              ? null
              : event.target.value
          )
        }
      >
        {!options[field].includes(value ?? "") && (
          <option value={value}>{String(value)}</option>
        )}
        {options[field].map(option => (
          <option key={option} value={option}>
            {option || "Non renseigné"}
          </option>
        ))}
      </select>
    );
  const numeric =
    typeof value === "number" || (value == null && numbers.has(field));
  return (
    <input
      aria-label={dataLabel(field)}
      type={numeric ? "number" : "text"}
      step="any"
      value={value ?? ""}
      placeholder={value == null ? "Non renseigné" : undefined}
      onChange={event =>
        onChange(
          numeric
            ? event.target.value === ""
              ? null
              : Number(event.target.value)
            : event.target.value
        )
      }
    />
  );
}
export function PasteSheet({onImport}:{onImport:(value:string)=>void}){
 const [draft,setDraft]=React.useState("");
 const [error,setError]=React.useState("");
 function apply(value:string){
  try{
    const parsed=JSON.parse(value.trim());
    if(!parsed||Array.isArray(parsed)||typeof parsed!=="object")throw new Error("Une fiche unique est attendue.");
    onImport(JSON.stringify(parsed));setDraft("");setError("");
  }catch{setError("JSON invalide ou fiche incompatible. Vérifiez le contenu collé.");}
 }
 return <div className="initiative-paste">
 <textarea rows={2} placeholder="Collez votre fiche JSON ici (Ctrl+V)" aria-label="Coller une fiche JSON" value={draft} onPaste={e=>e.stopPropagation()} onChange={event=>setDraft(event.target.value)}/>
 <button type="button" disabled={!draft.trim()} onClick={()=>apply(draft)}>Importer le JSON</button>
 {error&&<small role="alert">{error}</small>}</div>
}
export function DefinitionEditor({
  compact = false,
  json,
  onChange
}: {
  compact?: boolean;
  json: string;
  onChange: (json: string) => void;
}) {
  const [error, setError] = React.useState("");
  let source: any;
  try {
    source = JSON.parse(json);
    if (!source || typeof source !== "object" || Array.isArray(source))
      source = null;
  } catch {
    source = null;
  }
  const importText = (value: string) => {
    try {
      const parsed = JSON.parse(value.replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error("Une fiche unique est attendue.");
      onChange(JSON.stringify(parsed));
      setError("");
    } catch (reason) {
      onChange(value);
      setError(`Fiche illisible : ${reason.message}`);
    }
  };
  const importFields = (
      <div className="c-definition-import">
        <label>
          Importer une fiche
          <input
            aria-label="Importer une fiche JSON"
            type="file"
            accept=".json,.txt,application/json"
            onChange={async event => {
              const file = event.target.files?.[0];
              if (file) importText(await file.text());
            }}
          />
        </label>
        <PasteSheet onImport={importText}/>
      </div>
  );
  return (
    <section
      className="c-definition-editor"
      aria-label="Champs de la fiche"
      tabIndex={0}
      onPaste={event => {
        const pasted = event.clipboardData?.getData("text/plain");
        if (
          pasted &&
          (event.target === event.currentTarget ||
            pasted.trim().startsWith("{"))
        ) {
          event.preventDefault();
          importText(pasted);
        }
      }}
    >
      {compact ? <details className="cv-import"><summary>Importer une fiche</summary>{importFields}</details> : importFields}
      {error && <p role="alert">{error}</p>}
      {source ? (
        <StructuredEditor
          value={source}
          onChange={value => onChange(JSON.stringify(value))}
        />
      ) : (
        <p>Importer une définition valide pour modifier ses champs.</p>
      )}
    </section>
  );
}
