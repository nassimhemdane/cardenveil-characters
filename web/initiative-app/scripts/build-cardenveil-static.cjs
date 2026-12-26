const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const pkg = require("../package.json");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "public");
const target = path.resolve(root, "..", "public", "initiative");

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });
fs.cpSync(source, target, { recursive: true });

const assetRevision = crypto.createHash("sha256")
  .update(fs.readFileSync(path.join(source, "js", `ImprovedInitiative.${pkg.version}.js`)))
  .update(fs.readFileSync(path.join(source, "css", `improved-initiative.${pkg.version}.css`)))
  .update(fs.readFileSync(path.join(source, "cardenveil-theme.css")))
  .update(fs.readFileSync(path.join(source, "cardenveil-compact.css")))
  .update(fs.readFileSync(path.join(source,"cardenveil-v2.css")))
  .update(fs.readFileSync(__filename))
  .digest("hex").slice(0, 12);

const environment = JSON.stringify({
  EncounterId: "local", PostedEncounter: null, HasStorage: false,
  HasEpicInitiative: true, HasMythic: true, IsLoggedIn: true,
  SendMetrics: false, BaseUrl: "/initiative",
  PatreonLoginUrl: "/initiative/", GoogleAnalyticsId: "", SentryDSN: null
});

const head = title => `<!doctype html><html environmentJSON='${environment}'>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<meta name="theme-color" content="#f6f3ea"><title>${title}</title>
<link rel="stylesheet" href="/initiative/css/improved-initiative.${pkg.version}.css?v=${assetRevision}">
<link rel="stylesheet" href="/initiative/cardenveil-white.css?v=${assetRevision}">
<link rel="stylesheet" href="/theme-light.css">
<link rel="stylesheet" href="/initiative/cardenveil-theme.css?v=${assetRevision}">
<link rel="stylesheet" href="/initiative/cardenveil-compact.css?v=${assetRevision}">
<link rel="stylesheet" href="/initiative/cardenveil-v2.css?v=${assetRevision}">
<script>if(new URLSearchParams(location.search).get("embed")==="1")document.documentElement.classList.add("embedded-player-view");</script>
<script src="/initiative/js/ImprovedInitiative.${pkg.version}.js?v=${assetRevision}"></script><link rel="stylesheet" href="/navigation.css"></head>`;

const links = fs.readFileSync(path.resolve(root, "../navigation.html"), "utf8")
  .replace('__CURRENT__', '/initiative/')
  .replace('href="/initiative/"', 'href="/initiative/" aria-current="page"');
const navigation = `<header id="cv-navigation" class="cardenveil-site-header">${links}</header>`;

const splash = `<div class="loading-splash"><img src="/initiative/img/boot-white-on-darkred-192.png" alt=""><p>Chargement d’Initiative</p></div>`;
fs.writeFileSync(path.join(target, "index.html"), `${head("Improved Initiative — Cardenveil")}<body id="tracker">${navigation}${splash}<div id="app__container"></div></body></html>`);
fs.writeFileSync(path.join(target, "player.html"), `${head("Vue joueurs — Cardenveil")}<body id="playerview">${navigation}${splash}<div id="playerview__container"></div></body></html>`);
fs.copyFileSync(path.join(root, "license"), path.join(target, "LICENSE.txt"));
fs.writeFileSync(path.join(target, "credits.html"), `${head("Crédits — Cardenveil Encounters")}<body><main style="max-width:800px;margin:3rem auto;padding:1rem;background:#fff"><h1>Crédits et licences</h1><p>Cardenveil Encounters est une adaptation d’<a href="https://github.com/cynicaloptimist/improved-initiative">Improved Initiative</a> 3.17.4.</p><p>Copyright © 2015 Evan Bailey. Code d’origine distribué sous licence MIT.</p><p><a href="/initiative/LICENSE.txt">Lire la licence MIT complète</a></p><p><a href="/initiative/">Retour aux Encounters</a></p></main></body></html>`);

const dataRoot = path.join(target, "data");
const characterTarget = path.join(dataRoot, "cardenveil-characters");
fs.mkdirSync(characterTarget, { recursive: true });
const cataloguePath = path.resolve(root, "..", "public", "data", "characters.json");
const catalogue = fs.existsSync(cataloguePath) ? JSON.parse(fs.readFileSync(cataloguePath, "utf8")) : [];
const characterMetas = catalogue.map((character, index) => {
  const id = String(character.id || `character-${index + 1}`).replace(/[^a-z0-9_-]/gi, "-");
  fs.writeFileSync(path.join(characterTarget, `${id}.json`), JSON.stringify(character));
  return { ImageURL:character.portrait||"", Id: id, Name: character.identity?.nom || id, Path: "Cardenveil", Link: `/initiative/data/cardenveil-characters/${id}.json`, SearchHint: character.identity?.race || "Personnage", FilterDimensions: { Level: String(character.identity?.niveau || ""), Source: "Cardenveil", Type: character.identity?.race || "Personnage" }, LastUpdateMs: Date.parse(character.updatedAt || "") || 0 };
});
fs.writeFileSync(path.join(characterTarget, "index.json"), JSON.stringify(characterMetas));

const action = (id, name, actionType, tier, targetType, description, extra = {}) => ({ id, name, actionType, tier, target: targetType, description, ...extra });
const template = ({ id, name, type, category = "standard", hp, stats, combat, abilities, extra = {} }) => ({
  Id: id, Name: name, Path: "Templates Cardenveil", Source: "Cardenveil", Type: type,
  HP: { Value: hp, Notes: "" }, AC: { Value: combat.ac || 0, Notes: "Compatibilité" }, Speed: [`${combat.speed} m`],
  Abilities: { Str: stats.force, Dex: stats.agilite, Con: stats.force, Int: stats.esprit, Wis: stats.esprit, Cha: stats.social }, InitiativeModifier: combat.initiative,
  DamageVulnerabilities: extra.vulnerabilities || [], DamageResistances: extra.resistances || [], DamageImmunities: extra.immunities || [], ConditionImmunities: [], Saves: [], Skills: [], Senses: [], Languages: ["Commun"], Challenge: String(extra.powerLevel || 1), Traits: [], Actions: [], Reactions: [], LegendaryActions: [], BonusActions: [], MythicActions: [], CustomFields: [], Description: extra.description || "", Player: "", Version: pkg.version, ImageURL: "",
  Cardenveil: { schema: "cardenveil-creature", schemaVersion: 1, identity: { name, type, tags: extra.tags || ["Test"], category, powerLevel: extra.powerLevel || 1, description: extra.description || "" }, stats: Object.fromEntries(Object.entries(stats).map(([key, score]) => [key, { score }])), skills: {}, combat: { hp: { current: hp, maximum: hp, temporary: 0 }, passiveArmor: combat.armor || 0, parade: combat.parade || 0, deflection: combat.deflection || 0, ac: combat.ac, speed: combat.speed, initiative: combat.initiative, missThreshold: combat.miss || 1, criticalThreshold: combat.critical || 20, legendaryBreaks: { current: extra.breaks || 0, maximum: extra.breaks || 0 }, legendaryActions: { current: extra.legendary || 0, maximum: extra.legendary || 0 }, legendaryReactions: { current: extra.legendaryReactions || 0, maximum: extra.legendaryReactions || 0 }, resistances: extra.resistances || [], immunities: extra.immunities || [], vulnerabilities: extra.vulnerabilities || [], passiveTraits: extra.passiveTraits || [], resources: extra.resources || {} }, abilities, effects: extra.effects || [], bossPhases: extra.phases || [], events: extra.events || [], actionEconomy: { action: 1, bonusAction: 1, reaction: 1, movementRemaining: combat.speed, movementUses: 1 }, effectiveTurn: 0, library: { version: 1, isTemplate: true, lineageId: id, updatedAt: "2026-01-01T00:00:00.000Z", revisions: [] } }
});
const builtInTemplates = [
  template({ id: "template-gobelin-eclaireur", name: "Gobelin éclaireur", type: "Humanoïde", hp: 28, stats: { force: 8, agilite: 16, esprit: 10, social: 9 }, combat: { speed: 9, initiative: 3, parade: 2, deflection: 3, miss: 2 }, abilities: [action("dague", "Dague vicieuse", "action", 1, "unique", "Attaque rapide au corps à corps.", { associatedStat: "agilite", formula: "1d6 + AGI", damageType: "perforant", rangeMeters: 2 }), action("repli", "Repli furtif", "bonus", 1, "soi", "Se désengage puis se déplace de 4 mètres.")], extra: { description: "Test simple : initiative, attaque, dégâts et action bonus." } }),
  template({ id: "template-alchimiste-corrompu", name: "Alchimiste corrompu", type: "Humanoïde", hp: 72, stats: { force: 10, agilite: 12, esprit: 17, social: 11 }, combat: { speed: 8, initiative: 2, armor: 2, parade: 1, deflection: 2 }, abilities: [action("fiole", "Fiole caustique", "action", 1, "aoe", "Explosion acide dans une zone de 3 mètres.", { associatedStat: "esprit", formula: "2d6 + ESP", damageType: "acide", rangeMeters: 15, area: { shape: "cercle", dimensionsMeters: [3] }, save: { skill: "Acrobaties", dc: 14, success: "Moitié", failure: "Corrodé 2 rounds" }, conditions: ["Corrodé"] }), action("fumee", "Écran de fumée", "reaction", 2, "aoe", "Désavantage aux attaques dans la zone.", { limitedUses: { current: 2, maximum: 2, recharge: "combat" }, duration: "2 rounds" }), action("mutation", "Mutation instable", "bonus", 2, "soi", "Dépense un catalyseur.", { resourceCost: { catalyseur: 1 } })], extra: { powerLevel: 3, resources: { catalyseur: { current: 3, maximum: 3 } }, resistances: ["poison"], effects: [{ id: "vapeurs", name: "Vapeurs toxiques", category: "debuff", duration: 2, expiration: "global-round", visibleToPlayers: true }] } }),
  template({ id: "template-drake-tempete", name: "Drake de la tempête", type: "Dragon", category: "boss", hp: 240, stats: { force: 18, agilite: 14, esprit: 16, social: 12 }, combat: { speed: 12, initiative: 4, armor: 4, parade: 3, deflection: 2, miss: 2, critical: 19 }, abilities: [action("griffes", "Griffes foudroyantes", "action", 1, "multiple", "Frappe deux cibles.", { associatedStat: "force", formula: "2d6 + FOR", damageType: "foudre" }), action("souffle", "Souffle de tempête", "action", 2, "aoe", "Cône de vent et de foudre.", { associatedStat: "esprit", formula: "4d6 + ESP", damageType: "foudre", area: { shape: "cône", dimensionsMeters: [12] }, save: { skill: "Résilience", dc: 16, success: "Moitié", failure: "Repoussé de 6 m" }, limitedUses: { current: 1, maximum: 1, recharge: "5-6" } }), action("aile", "Battement d’aile", "legendaire", 2, "aoe", "Renverse les ennemis proches.", { resourceCost: { legendaire: 1 }, conditions: ["À terre"] }), action("oeil", "Œil du cyclone", "reaction-legendaire", 3, "soi", "Réduit les dégâts et se déplace.", { resourceCost: { reactionLegendaire: 1 } })], extra: { powerLevel: 7, legendary: 3, legendaryReactions: 1, breaks: 2, resistances: ["foudre", "air"], vulnerabilities: ["terre"], passiveTraits: ["Vol", "Aura de tempête"], phases: [{ id: "phase-orage", name: "Orage déchaîné", description: "Phase à 50 % de PV.", hpPercentAtMost: 50 }], events: [{ id: "event-foudre", name: "Impact de foudre", description: "La foudre frappe une zone.", trigger: "Round 3", ready: false, confirmed: false }] } })
];
const templates = require("./cardenveil-test-creatures.cjs");
const templateTarget = path.join(dataRoot, "enemy-templates");
fs.mkdirSync(templateTarget, { recursive: true });
const templateMetas = templates.map(item => { fs.writeFileSync(path.join(templateTarget, `${item.Id}.json`), JSON.stringify(item)); return { Id: item.Id, Name: item.Name, Path: item.Path, Link: `/initiative/data/enemy-templates/${item.Id}.json`, SearchHint: item.Type, FilterDimensions: { Level: item.Challenge, Source: "Cardenveil", Type: item.Type }, LastUpdateMs: 0 }; });
fs.writeFileSync(path.join(templateTarget, "index.json"), JSON.stringify(templateMetas));

// Bestiaire Cardenveil : native `cardenveil-npc` JSON produced by web/build.py (bestiaire_pages.py).
const bestiarySource = path.resolve(root, "..", "public", "data", "bestiaire");
const bestiaryTarget = path.join(dataRoot, "bestiaire");
fs.mkdirSync(bestiaryTarget, { recursive: true });
const bestiaryIndexPath = path.join(bestiarySource, "index.json");
const bestiary = fs.existsSync(bestiaryIndexPath) ? JSON.parse(fs.readFileSync(bestiaryIndexPath, "utf8")) : [];
const bestiaryMetas = bestiary.map(entry => {
  fs.copyFileSync(path.join(bestiarySource, `${entry.id}.json`), path.join(bestiaryTarget, `${entry.id}.json`));
  return { Id: entry.id, Name: entry.nom, ImageURL: entry.portrait || "", Path: "Bestiaire Cardenveil", Link: `/initiative/data/bestiaire/${entry.id}.json`, SearchHint: `${entry.rangLabel} ${entry.typeCreature} ${entry.nomSource} ${entry.ancienNom || ""}`, FilterDimensions: { Level: String(entry.niveau), Source: entry.nomSource.startsWith("Cardenveil NG") ? entry.nomSource : "Cardenveil · SRD 5.1", Type: entry.typeCreature }, LastUpdateMs: 0 };
});
fs.writeFileSync(path.join(bestiaryTarget, "index.json"), JSON.stringify(bestiaryMetas));
if (!bestiaryMetas.length) console.warn("Bestiaire absent : lancer web/build.py avant npm run build:cardenveil.");

fs.writeFileSync(path.join(target, "cardenveil-white.css"), `
:root{--cardenveil-gold:var(--red)}
.cardenveil-site-header{position:fixed;inset:0 0 auto 0;z-index:100;height:52px;display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:18px;padding:0 max(24px,calc((100vw - 1380px)/2));background:#fff;border-bottom:1px solid #d8d5ce;color:#26231f;box-shadow:0 1px 7px #0002}.cardenveil-site-header .brand{color:#8f1717;font-weight:800;letter-spacing:.08em;text-decoration:none}.cardenveil-site-header nav{display:flex;flex-direction:row;align-items:center;gap:18px;overflow:auto}.cardenveil-site-header nav a{color:#4b4741;text-decoration:none;white-space:nowrap;font-size:13px}.cardenveil-site-header nav a[aria-current]{color:#8f1717;border-bottom:2px solid #8f1717;padding-block:17px 15px}.cardenveil-site-header .language-switch{gap:8px}.cardenveil-site-header .language-switch a{padding:4px}body#tracker,body#playerview{padding-top:52px}@media(max-width:760px){.cardenveil-site-header{height:auto;min-height:52px;padding:8px 12px;gap:8px;flex-wrap:wrap}.cardenveil-site-header nav{gap:10px}.cardenveil-site-header nav a{font-size:11px}.cardenveil-site-header nav a[aria-current]{padding:4px 0}body#tracker,body#playerview{padding-top:82px}}
.loading-splash{position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--page-bg-inverted);color:var(--text-inverted)}
.loading-splash img{width:96px}
.c-cardenveil-statblock__summary,.c-cardenveil-statblock__stats,.c-cardenveil-statblock__thresholds{display:block;margin:.35rem 0}.c-cardenveil-statblock__summary>div,.c-cardenveil-statblock__stats>div,.c-cardenveil-statblock__thresholds>div,.c-cardenveil-statblock__line,.c-cardenveil-statblock__defenses>p{display:block;margin:.2rem 0;padding:0;background:none;border:0;text-align:left}.c-cardenveil-statblock .stat-label{margin-right:.35rem}.c-cardenveil-statblock article{padding:.4rem 0;border:0}.c-cardenveil-statblock article>div{display:block}.c-cardenveil-statblock article>div>span{margin-left:.35rem}.c-cardenveil-statblock section{display:block;margin:.55rem 0}.c-cardenveil-statblock section h4{margin:.45rem 0 .2rem;border-bottom:1px solid var(--red)}.c-cardenveil-statblock section p{margin:.2rem 0}.c-cardenveil-statblock__chips{display:block}.c-cardenveil-statblock__chips span{display:block;padding:0;border:0;background:none}
.c-cardenveil-phasebar{display:flex;align-items:center;gap:.65rem;position:sticky;top:0;z-index:3;padding:.45rem .75rem;background:#fff;border-bottom:2px solid #a97823;box-shadow:0 2px 8px #0001}.c-cardenveil-phasebar>span:nth-of-type(2){flex:1}.c-cardenveil-phasebar .phase{padding:.25rem .5rem;background:#eee5d3;border-radius:3px}.c-cardenveil-phasebar button{border:1px solid #a97823;background:#fff;padding:.35rem .55rem;color:#5f4317}@media(max-width:760px){.c-cardenveil-phasebar{flex-wrap:wrap}.c-cardenveil-phasebar>span:nth-of-type(2){flex-basis:100%;order:3}}
.c-cardenveil-editor{padding:1rem}.c-cardenveil-editor__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:.65rem}.c-cardenveil-editor__stats{display:grid;grid-template-columns:repeat(4,1fr);gap:.65rem}.c-cardenveil-editor__ability{margin:1rem 0;padding:1rem;border:1px solid #d8c8a5;background:#faf8f2}.c-cardenveil-editor__ability header{display:flex;justify-content:space-between}.c-cardenveil-editor textarea{width:100%;min-height:6rem}@media(max-width:700px){.c-cardenveil-editor__stats{grid-template-columns:repeat(2,1fr)}}
.c-player-view__cardenveil-phase{padding:.7rem;text-align:center;background:#fff8e8;color:#513a14;border-bottom:2px solid #a97823;font:700 1.05rem Georgia,serif;letter-spacing:.04em}
.c-action-economy{margin:.45rem 0;padding:0;border:0;background:none}.c-action-economy>div{display:block}.c-action-economy button{display:block;width:100%;margin:.2rem 0;padding:.3rem .45rem;text-align:left;border:1px solid #d8c8a5;background:#fff}.c-action-economy button:disabled{opacity:.4}.c-action-economy__legendary{margin:.35rem 0;font-size:.85rem}.c-action-economy output{display:block;margin-top:.35rem}.c-action-economy output.is-success{color:#386331}.c-action-economy output.is-failure{color:#8b3027}
.c-cardenveil-player-panel{margin:.65rem 0;padding:.65rem;border:1px solid #d8c8a5;background:#fff}.c-cardenveil-player-panel h4{margin:0 0 .5rem}.c-cardenveil-player-panel__tokens{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.35rem}.c-cardenveil-player-panel__tokens>div,.c-cardenveil-player-panel__deck{display:flex;align-items:center;gap:.35rem}.c-cardenveil-player-panel__tokens span{flex:1}.c-cardenveil-player-panel button{border:1px solid #a97823;background:#faf6eb;color:#5f4317;padding:.2rem .4rem}.c-cardenveil-player-panel__deck{margin:.55rem 0;flex-wrap:wrap}.c-cardenveil-player-panel__cards>article{display:flex;justify-content:space-between;align-items:center;gap:.5rem;margin:.3rem 0;padding:.35rem;border-left:3px solid #a97823;background:#faf8f2}.c-cardenveil-player-panel__cards article div{display:flex;gap:.25rem;flex-wrap:wrap}@media(max-width:600px){.c-cardenveil-player-panel__tokens{grid-template-columns:1fr}}
.c-cardenveil-ability-roll{display:flex;align-items:center;gap:.55rem}.c-cardenveil-ability-roll button{padding:.3rem .5rem;border:1px solid #a97823;background:#fff8e8}.c-cardenveil-ability-roll output{font-size:.85rem;font-weight:600}
.c-encounter-role{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.5rem;margin:.65rem 0;padding:.65rem;background:#f4efe4;border:1px solid #d8c8a5}.c-encounter-role label{display:flex;gap:.4rem;align-items:center}.c-encounter-role input,.c-encounter-role select{min-width:0;flex:1}
.c-encounter-role__visibility{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:.5rem;border:1px solid #d8c8a5}.c-encounter-role__visibility label{white-space:nowrap}.combatant__cardenveil-details{grid-column:1/-1;padding:.45rem .7rem;background:#faf8f2;border-top:1px solid #d8c8a5}.combatant__cardenveil-stats,.combatant__cardenveil-effects{display:flex;flex-wrap:wrap;gap:.4rem}.combatant__cardenveil-stats span,.combatant__cardenveil-effects span{padding:.2rem .35rem;border:1px solid #d8c8a5;background:#fff}.combatant__cardenveil-details article{margin:.35rem 0;padding:.3rem;border-left:3px solid #a97823}.combatant__cardenveil-details article p{margin:.2rem 0 0}
.c-cardenveil-balance{position:relative;cursor:pointer}.c-cardenveil-balance>div{padding:.2rem .45rem;background:#fff;border-inline:1px solid #d8c8a5}.c-cardenveil-balance>div:last-child{border-bottom:1px solid #d8c8a5}.c-cardenveil-balance .warning{color:#8b3027;font-weight:600}
.c-cardenveil-editor__resources>div,.c-action-economy__resources span{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;margin:.35rem 0;padding:.4rem;background:#faf8f2;border:1px solid #d8c8a5}.c-cardenveil-editor__resources input{max-width:9rem}.c-action-economy__resources{display:block!important}.c-action-economy__resources span b{margin-right:auto}.c-action-economy__resources button{display:inline-block;width:auto;margin:0}
.c-cardenveil-editor__portrait{min-height:120px;margin:0 0 1rem;padding:1rem;border:2px dashed #d8c8a5;align-items:center;justify-content:center;gap:.75rem;background:#faf8f2}.c-cardenveil-editor__portrait img{width:96px;height:96px;object-fit:cover}.c-cardenveil-editor__portrait input{display:block}.c-action-economy>summary{cursor:pointer;padding:.35rem 0;font-weight:600}.c-action-economy__buttons{display:block!important}
`);
console.log(`Cardenveil static Improved Initiative built at ${target}`);
