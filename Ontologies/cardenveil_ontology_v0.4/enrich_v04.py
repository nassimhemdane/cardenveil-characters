"""V0.3 -> V0.4 : enrichissement de la couche thématique/visuelle (pictogrammes).

Idempotent : repart toujours des fichiers V0.3 figés (../Cardenveil_Codex_Benchmark_V0.3/cardenveil_ontology_v0.3)
et réécrit themes_visual.json, icon.schema.json, ability.schema.json, ability.universal.schema.json, ontology.json ici.
La couche mécanique (opérations, propriétés, événements, profils, règles) n'est PAS modifiée.
V0.4.1 : définitions (definitions_fr.tsv), concepts hors médiéval-fantasy signalés, cinq concepts ajoutés.
Source des ajouts : test pictogrammes du 2026-12-17 (D:/Cardenveil/picto_test/PICTO_REPORT.md).
"""
import json, pathlib
HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE.parent / 'Cardenveil_Codex_Benchmark_V0.3' / 'cardenveil_ontology_v0.3'
VERSION = '0.4.0'
REVISION = '0.4.1'  # n'ajoute que des informations et des concepts : une annotation 0.4.0 reste valide

NEW_FACETS = [
    {"id": "marker", "label": {"fr": "Badge d'effet", "en": "Effect marker"},
     "scope_fr": "Signe graphique superposé au pictogramme principal pour indiquer un effet de règle, un ciblage ou une temporalité ; ne décrit jamais le sujet principal.",
     "applies_to": ["ability", "icon"]},
]

# (id, fr, en, aliases, kind)
G, K = 'group', 'concept'
NEW = [
    # --- form.state : états visibles (infligés ou subis) ---
    ("form.state", "État visible", "Visible state", [], G),
    ("form.state.paralyzed", "Paralysé", "Paralyzed", ["figé", "immobilisé net"], K),
    ("form.state.stunned", "Étourdi", "Stunned", ["sonné", "hébété", "daze"], K),
    ("form.state.frightened", "Apeuré", "Frightened", ["panique", "terreur"], K),
    ("form.state.charmed", "Charmé", "Charmed", ["hypnotisé", "envoûté", "hypnose"], K),
    ("form.state.invisible", "Invisible", "Invisible", ["disparition"], K),
    ("form.state.intangible", "Intangible", "Intangible", ["immatériel", "traversé par les coups"], K),
    ("form.state.blinded", "Aveuglé", "Blinded", ["œil barré", "yeux bandés"], K),
    ("form.state.silenced", "Réduit au silence", "Silenced", ["bouche close", "muet"], K),
    ("form.state.asleep", "Endormi", "Asleep", ["sommeil"], K),
    ("form.state.laughing", "Fou rire", "Laughing fit", ["rire incontrôlable"], K),
    ("form.state.prone", "À terre", "Prone", ["renversé"], K),
    ("form.state.restrained", "Entravé", "Restrained", ["ligoté", "enraciné"], K),
    ("form.state.confused", "Confus", "Confused", ["désorienté"], K),
    ("form.state.enraged", "Enragé", "Enraged", ["furie", "berserk"], K),
    ("form.state.poisoned", "Empoisonné", "Poisoned", ["intoxiqué"], K),
    ("form.state.petrified", "Pétrifié", "Petrified", ["changé en pierre"], K),
    ("form.state.weakened", "Affaibli", "Weakened", ["épuisé"], K),
    ("form.state.suffocating", "Suffoquant", "Suffocating", ["étouffement", "gorge serrée"], K),
    # --- form.motion : gestes martiaux et tactiques ---
    ("form.motion.parry", "Parade", "Parry", ["riposte", "déviation"], K),
    ("form.motion.dodge", "Esquive", "Dodge", ["évitement", "pas de côté"], K),
    ("form.motion.guard_stance", "Posture de garde", "Guard stance", ["kata", "garde"], K),
    ("form.motion.dash", "Ruée", "Dash", ["charge éclair", "élan"], K),
    ("form.motion.flurry", "Rafale de coups", "Flurry", ["enchaînement"], K),
    ("form.motion.quick_draw", "Dégainé", "Quick draw", ["iaijutsu", "iai"], K),
    ("form.motion.charge_up", "Coup chargé", "Charged strike", ["concentration d'énergie avant frappe"], K),
    ("form.motion.mount", "Chevauchée", "Mounting", ["monture", "juché sur une créature"], K),
    ("form.motion.pull", "Attraction", "Pull", ["attirer", "harpon"], K),
    ("form.motion.push", "Répulsion", "Push", ["repousser", "projection"], K),
    ("form.motion.throw", "Lancer", "Throw", ["jet d'objet"], K),
    ("form.motion.juggle", "Jonglage", "Juggling", [], K),
    ("form.motion.flip", "Acrobatie", "Flip", ["salto", "pirouette"], K),
    ("form.motion.intercept", "Interposition", "Intercept", ["s'interposer", "protéger un allié"], K),
    ("form.motion.flee", "Fuite", "Flee", ["retraite"], K),
    ("form.motion.plant", "Ancrage au sol", "Planting", ["arme plantée"], K),
    # --- form.manifestation / emission / field ---
    ("form.manifestation.duplicate", "Double", "Duplicate", ["dédoublement", "image rémanente", "clone magique"], K),
    ("form.manifestation.decoy", "Leurre", "Decoy", ["mirage", "faux double"], K),
    ("form.manifestation.resize", "Changement de taille", "Resize", ["agrandissement", "rétrécissement"], K),
    ("form.manifestation.camouflage", "Camouflage", "Camouflage", ["fondu dans le décor"], K),
    ("form.manifestation.levitation", "Lévitation", "Levitation", ["flottement"], K),
    ("form.manifestation.spikes", "Pointes", "Spikes", ["épines", "pics"], K),
    ("form.manifestation.animated_object", "Objet animé", "Animated object", ["armes flottantes"], K),
    ("form.emission.siphon", "Siphon", "Siphon", ["drain", "vol de vie"], K),
    ("form.emission.redirect", "Renvoi", "Redirect", ["déviation", "convergence", "réflexion"], K),
    ("form.field.veil", "Voile", "Veil", ["rideau"], K),
    ("form.field.imbuement", "Imprégnation", "Imbuement", ["arme enchantée", "aura d'arme"], K),
    # --- entités ---
    ("entity.fantasy.summon", "Créature invoquée", "Summoned creature", ["invocation", "serviteur"], K),
    ("entity.fantasy.doppelganger", "Double maléfique", "Doppelganger", ["sosie"], K),
    ("entity.fantasy.monster", "Monstre", "Monster", ["bête monstrueuse"], K),
    ("entity.person.parent", "Figure parentale", "Parent figure", ["mère", "père"], K),
    ("entity.fauna.owl", "Hibou", "Owl", ["chouette"], K),
    # --- objets ---
    ("object.weapon.generic", "Arme (générique)", "Weapon (generic)", ["arme quelconque"], K),
    ("object.tool.ball", "Balle", "Ball", [], K),
    ("object.tool.balloon", "Ballon", "Balloon", ["baudruche"], K),
    ("object.tool.whistle", "Sifflet", "Whistle", [], K),
    ("object.tool.puppet", "Marionnette", "Puppet", ["pantin"], K),
    ("object.tool.origami", "Origami", "Origami", ["papier plié"], K),
    # --- domaines ---
    ("domain.metaphysics.fear", "Peur", "Fear", ["effroi"], K),
    ("domain.metaphysics.rage", "Rage", "Rage", ["colère", "furie"], K),
    ("domain.metaphysics.possession", "Possession", "Possession", ["contrôle du corps"], K),
    ("domain.metaphysics.sacrifice", "Sacrifice", "Sacrifice", ["offrande"], K),
    ("domain.physics.teleportation", "Téléportation", "Teleportation", ["clignement", "transfert"], K),
    ("domain.physics.scale", "Échelle", "Scale", ["taille"], K),
    ("domain.culture.humor", "Humour", "Humor", ["comique", "farce"], K),
    ("domain.culture.circus", "Cirque", "Circus", ["fête foraine", "clown"], K),
    # --- substance ---
    ("medium.energy.prismatic", "Énergie prismatique", "Prismatic energy", ["élément aléatoire", "multi-élémentaire"], K),
    # --- marker : badges d'effet ---
    ("marker.rule", "Effet de règle", "Rule effect", [], G),
    ("marker.rule.reaction", "Réaction", "Reaction", ["déclenché"], K),
    ("marker.rule.extra_action", "Action supplémentaire", "Extra action", ["économie d'action"], K),
    ("marker.rule.cost_reduction", "Coût réduit", "Cost reduction", [], K),
    ("marker.rule.buff", "Amélioration", "Buff", ["flèche haute"], K),
    ("marker.rule.debuff", "Affaiblissement", "Debuff", ["flèche basse"], K),
    ("marker.rule.negation", "Négation", "Negation", ["barré", "interdit"], K),
    ("marker.rule.duration", "Durée", "Duration", ["persistant"], K),
    ("marker.rule.concentration", "Concentration", "Concentration", [], K),
    ("marker.rule.recharge", "Recharge", "Recharge", ["récupération"], K),
    ("marker.target", "Ciblage", "Targeting", [], G),
    ("marker.target.self", "Soi", "Self", [], K),
    ("marker.target.ally", "Allié", "Ally", [], K),
    ("marker.target.enemy", "Ennemi", "Enemy", [], K),
    ("marker.target.mark", "Cible désignée", "Marked target", ["réticule", "désignation"], K),
    ("marker.target.area", "Zone", "Area", [], K),
]

# --- V0.4.1 : notions présentes dans les capacités publiées mais sans concept (voir CHANGELOG) ---
NEW_041 = [
    ("domain.metaphysics.healing", "Soin", "Healing", ["guérison", "régénération", "soigner"], K),
    ("form.motion.bite", "Morsure", "Biting", ["mordre", "dévorer"], K),
    ("form.motion.taunt", "Provocation", "Taunting", ["provoquer", "narguer"], K),
    ("form.motion.swap", "Échange de place", "Swapping places", ["permutation", "transposition"], K),
    ("form.state.slowed", "Ralenti", "Slowed", ["ralentissement", "mouvement réduit"], K),
]
# Classés « technologiques » en V0.3 mais naturels dans un monde médiéval-fantasy.
IN_SETTING = ("origin.technological.mechanical domain.information.surveillance domain.information.identity medium.engineered.explosive "
              "medium.engineered.medicine object.technology.magnet object.technology.prosthesis").split()
# Modernes ou de science-fiction : gardés dans l'ontologie, mais jamais proposés pour Cardenveil.
OUT_OF_SETTING = (
    "domain.physics.quantum domain.physics.relativity medium.matter.plastic medium.matter.plasma medium.matter.antimatter "
    "medium.matter.dark_matter medium.energy.radiation medium.energy.laser medium.energy.dark_energy medium.energy.zero_point_energy "
    "form.manifestation.hologram entity.person.scientist entity.person.engineer entity.person.pilot entity.synthetic.robot "
    "entity.synthetic.drone entity.synthetic.mech entity.synthetic.cyborg entity.synthetic.nanobot entity.synthetic.ai_agent "
    "entity.synthetic.clone entity.synthetic.swarm_intelligence object.weapon.firearm object.weapon.pistol object.weapon.rifle "
    "object.weapon.shotgun object.weapon.sniper_rifle object.weapon.grenade object.weapon.missile object.weapon.energy_weapon "
    "object.weapon.railgun object.weapon.orbital_weapon object.weapon.sonic_weapon object.weapon.chainsaw object.armor.spacesuit "
    "object.armor.exoskeleton object.consumable.syringe object.consumable.pill object.consumable.capsule environment.celestial.wormhole "
    "environment.celestial.supernova environment.built.factory environment.built.space_station environment.built.bunker "
    "environment.built.orbital_platform environment.built.virtual_world delivery.channel.remote delivery.channel.wireless "
    "delivery.channel.network").split()

def definitions():
    out = {}
    for number, line in enumerate((HERE / 'definitions_fr.tsv').read_text(encoding='utf-8').splitlines(), 1):
        if not line.strip() or line.startswith('#'): continue
        cid, text, contrast = line.split('\t')
        assert cid not in out and text, f'definitions_fr.tsv:{number}'
        out[cid] = (text, [tuple(x.strip() for x in part.split(' : ', 1)) for part in contrast.split(' ; ') if part.strip()])
    return out

def revise(tv):
    by = {c['id']: c for c in tv['concepts']}
    for cid in IN_SETTING: by[cid]['scope'] = 'core_or_compatible'
    for cid in OUT_OF_SETTING: by[cid]['scope'] = 'optional_nonfantasy'
    for cid, (text, contrast) in definitions().items():
        by[cid]['definition_fr'] = text
        if contrast:
            for other, _ in contrast: assert by[other]['kind'] == K and other != cid, (cid, other)
            by[cid]['distinguish_fr'] = [{'concept': other, 'prefer_when': when} for other, when in contrast]
    tv['version'] = REVISION

def build():
    tv = json.load(open(SRC / 'themes_visual.json', encoding='utf-8'))
    old_ids = [c['id'] for c in tv['concepts']]
    have = set(old_ids)
    tv['version'] = VERSION
    tv['facets'] = tv['facets'] + [f for f in NEW_FACETS if f['id'] not in {x['id'] for x in tv['facets']}]
    added = []
    for since, (cid, fr, en, al, kind) in [(VERSION, n) for n in NEW] + [(REVISION, n) for n in NEW_041]:
        assert cid not in have, cid
        facet = cid.split('.')[0]
        parent = cid.rsplit('.', 1)[0] if cid.count('.') >= 1 and kind == K else None
        if parent and parent not in have: raise SystemExit(f'parent manquant {parent} pour {cid}')
        tv['concepts'].append({"id": cid, "facet": facet, "label": {"fr": fr, "en": en}, "aliases": al,
                               "broader": [parent] if parent else [], "kind": kind, "related": [],
                               "scope": "core_or_compatible", "added_in": since})
        have.add(cid); added.append(cid)
    new_ids = [c['id'] for c in tv['concepts']]
    revise(tv)
    style = {c['id'] for c in tv['concepts'] if c['facet'] == 'style'}

    def patch(o):
        # remplace toute liste d'énumération de concepts (contient origin.physical.martial) par la version étendue
        if isinstance(o, dict):
            for k, v in o.items():
                if isinstance(v, list) and 'origin.physical.martial' in v and len(v) > 300:
                    keep_style = any(x in style for x in v)
                    o[k] = v + [x for x in added if x not in v and (keep_style or x not in style)]
                else: patch(v)
        elif isinstance(o, list):
            for x in o: patch(x)
        return o

    out = {}
    out['themes_visual.json'] = tv
    for name in ['icon.schema.json', 'ability.schema.json', 'ability.universal.schema.json']:
        s = patch(json.load(open(SRC / name, encoding='utf-8')))
        if name == 'icon.schema.json': s['$id'] = 'urn:cardenveil:icon:' + REVISION
        out[name] = s
    onto = json.load(open(SRC / 'ontology.json', encoding='utf-8'))
    onto['themes_visual'] = tv
    for k in ('schemas',):
        if k in onto: patch(onto[k])
    onto['version_visual'] = REVISION
    out['ontology.json'] = onto
    for name, data in out.items():
        (HERE / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(old_ids)} -> {len(new_ids)} concepts (+{len(added)}), facettes {len(tv["facets"])}')

if __name__ == '__main__':
    build()
