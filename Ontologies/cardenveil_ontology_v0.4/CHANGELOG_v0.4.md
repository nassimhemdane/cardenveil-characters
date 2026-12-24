# V0.4.1: definitions, setting and five concepts

*24 December 2026.* Additive only: no identifier, label, alias or parent of V0.4.0 is removed or changed, so 0.4.0 annotations stay valid. The mechanical layer and the validation report are unchanged.

- **Definitions:** 211 concepts now carry `definition_fr`, and most of them `distinguish_fr` (neighbouring concept, and when to prefer it). Obvious concepts (wolf, sword) have none. Source to edit: `definitions_fr.tsv`, then `python enrich_v04.py`.
- **Setting:** 49 modern or science-fiction concepts move to `optional_nonfantasy`, and 7 that fit the setting (mechanical, identity, surveillance, explosive, medicine, magnet, prosthesis) leave it. `optional_nonfantasy` concepts remain valid but are never offered to the annotator.
- **New concepts** (`"added_in": "0.4.1"`), each backed by published abilities: `domain.metaphysics.healing`, `form.motion.bite`, `form.motion.taunt`, `form.motion.swap`, `form.state.slowed`. Healing was the clearest gap: of 30 abilities mentioning it in the audited sample, 10 were annotated `domain.metaphysics.life`.
- **Known trap:** `form.emission.cone` is labelled « Souffle » but is used for every cone-shaped effect. The definition says so; the label is kept for compatibility.

# Cardenveil ontology: V0.4.0, visual layer enriched for pictograms

*17 December 2026.*

## Scope

V0.4 is derived from the frozen V0.3. **Only the thematic and visual layer changes.**

**Unchanged:**
- operations, properties, events, geometries and entity kinds;
- the `cardenveil` and `dnd5e_observed` profiles and the rules;
- the 5 V0.3 design examples. The validation report is identical to V0.3's.

**V0.3 is untouched** in `../Cardenveil_Codex_Benchmark_V0.3/cardenveil_ontology_v0.3/`. It remains the reference of the 16 December 2026 benchmark (26/26 frozen files verified).

**To rebuild V0.4:** run `python enrich_v04.py`. The script is idempotent and always starts from V0.3.

## Changes

**Concepts:** 523 → 605, an increase of 82 (79 concepts and 3 groups). Every new entry carries `"added_in": "0.4.0"`.

**Facets:** 11 → 12, with the new `marker` facet (effect badge). It applies to both `ability` and `icon`.

| Group | Additions |
|---|---|
| `form.state` (new) | 18 visible states: paralyzed, stunned, frightened, charmed (hypnotised), invisible, intangible, blinded, silenced, asleep, laughing fit, prone, restrained, confused, enraged, poisoned, petrified, weakened, suffocating |
| `form.motion` | 16 tactical and martial moves: parry, dodge, guard stance, dash, flurry, quick draw, charged strike, mounting, pull, push, throw, juggling, flip, intercept, flee, planting |
| `form.manifestation`, `form.emission`, `form.field` | double, decoy, resize, camouflage, levitation, spikes, animated object, siphon, redirect, veil, imbuement |
| `entity` | summoned creature, doppelganger, monster, parent figure, owl |
| `object` | generic weapon, ball, balloon, whistle, puppet, origami |
| `domain` | fear, rage, possession, sacrifice, teleportation, scale, humor, circus |
| `medium` | prismatic energy (random or multiple element) |
| `marker.rule` (new) | reaction, extra action, cost reduction, buff, debuff, negation, duration, concentration, recharge |
| `marker.target` (new) | self, ally, enemy, marked target, area |

**Usage convention for `marker`:** a marker is a badge overlaid on the main pictogram. It is never the primary subject, so use it only with the `secondary` or `contextual` role.

**Files updated:**
- `themes_visual.json` (version 0.4.0);
- the concept enum in `icon.schema.json` (`$id` 0.4.0), `ability.schema.json` and `ability.universal.schema.json`;
- `themes_visual` in `ontology.json`, plus the `version_visual` field.

## Rationale

The additions come from the pictogram test in `D:/Cardenveil/picto_test/PICTO_REPORT.md`. On 75 Cardenveil abilities annotated with V0.3:
- only 34 % had a sufficient visual vocabulary;
- 47 of the 79 missing concepts belonged to `form`: visible states and tactical moves, which are exactly what tells the abilities on a single sheet apart;
- 72 % of abilities have no damage type, so recoloring by damage type cannot distinguish them.

**Limit:** the concepts were chosen from that sample. The gain therefore has to be measured on held-out abilities (see `D:/Cardenveil/picto_test/heldout/`).
