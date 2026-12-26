"""Recalcule le bestiaire NG selon ``equilibrage.json`` et écrit ``equilibre.json``.

    python web/bestiaire/ng/equilibrer.py

``creatures.json`` (valeurs d'origine) n'est jamais modifié : relancer le script repart toujours de lui.
Unité de compte : le d6 (3,5 dégâts), comme dans le guide de conversion des PNJ.
"""
import copy
import json
import math
import re
import unicodedata
from pathlib import Path

HERE = Path(__file__).parent
MULT = {"AT": 0.75, "1": 1, "2": 1.3, "3": 1.6}
COST = {"1": 2, "2": 5, "3": 9}
USAGES = {"Action": ("action", "actions"), "Bonus Action": ("bonusAction", "bonusActions"), "Réaction": ("reaction", "reactions")}
SOFT = re.compile(
    r"prone|\ba ?terre|repouss|\bpush|pousse|\battir|\bpull|immobil|entrav|restrain|ralent|slow|"
    r"(vitesse|speed|mouvement|deplacement)[^.]{0,30}(deux|moitie|half|halved)|desavantage|disadvantage|aveugl|blind|"
    r"apeur|frighten|\bfear|terrori|provoqu|taunt|charm|agripp|\bgrap|saisi|silence|enrag|affol|paniqu|desarm|"
    r"desorient|affaibl|weaken|fatigu|renvers|knock|projet(te|ee)|invulner|annule les reac|perd (sa|ses) react")
CONDITION = re.compile(r"(si|contre|sur) (la|une|les|le) (cible|creature)s?[^.,:;]{0,40}(est|sont|deja|a terre|aterre|agripp|immobil)[^.,:;]*"
                       r"|if the target is[^.]*|necessite[^.]*")
HEAL = re.compile(r"(soign|\bsoin|heal|recuper|regagn|regener|restor|regain)[^.;]{0,45}$")
GAIN = re.compile(r"(soign|\bsoin|heal|recuper|regagn|regener|restor|regain|gagne|grant|gains?\b|accorde|absorb)[^.;]{0,60}$")
LASTING = re.compile(r"^[^.;:)]{0,25}(/ ?tour|/ ?round|par tour|par round|per turn|/fin de tour|a chaque tour)")
TOKEN = re.compile(
    r"(?<!lance )(?:(?P<sum>\d+) ?\+ ?(?=\d))?(?P<par>\d+ ?\((?=\d))?"
    r"(?:(?P<db>\d+(?:[.,]\d+)?) ?DB\b|(?P<n>\d+)d(?P<faces>\d+)(?P<vb> ?VB)?)(?P<flat> ?\+ ?\d+(?!d|[.,]?\d* ?DB))?(?P<close>\))?(?! (?:actions?|gargouilles?|loups?|cases?|tours?|rounds?|turns?)\b)")
PLACE = re.compile(r"\{(?:(\d)x)?(DB|VB|SOIN)\}")
DC = re.compile(r"\b(DC|CD|DD) ?(\d+)")
HP = re.compile(r"(?<![\d,.%d])(\d+)( ?(?:PV|pvs|HP|hit points|temporary (?:HP|hit points)))\b")
PARRY_NAME = re.compile(r"parade|parry|block-damage|^block$|^shield$|bastion-floral|parry-via|deviation-brutale")
PARRY_VALUE = re.compile(
    r"(?P<whole>Parade ?=.*?(?=, dev|;|$)|\+\d+ AC\b|[Pp]arade (?!de)\d+)|"
    r"(?P<head>[Pp]arade de |[Pp]arry (?=\d)|(?:d[ée]g[âa]ts?|entrante|re[çc]ue?s?|r[ée]duction|damage taken|damage) (?:de |by )|"
    r"r[ée]duction (?=\d)|bloquer |r[ée]duit (?=\d)|r[ée]duit de |usqu['’]à )(?:\d+d\d+ ?\+ ?\d+|\d+(?: \(parry[^)]*\))?)", re.M)
FLAT_GUARD = {"thorbjorn/champignon-protecteur", "mushroom-lord-thrall/protection-mycelienne", "frozek/attenuation-de-sort",
              "lirena-mage/magic-armor", "italique-cryomancien-de-terrain/pilier-de-glace"}
MENTAL = {"arcanes", "perspicacite", "investigation", "culture", "persuasion", "intimidation", "representation"}


def read(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))


def norm(text):
    return unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode().lower()


def modifier(score):
    return (score - 10) // 2


def fmt(value):
    return str(int(value)) if value == int(value) else str(value).replace(".", ",")


def miss_threshold(agility):
    return 1 if agility >= 10 else 2 if agility >= 8 else 3


def db_equivalent(weapon, stats, miss):
    """Espérance d'un DB en d6 : raté, modificateur et critique explosif (guide, section 7.5)."""
    faces = int(str(weapon["de"]).lstrip("d"))
    bonus = modifier(stats[weapon["caracteristique"]]) + weapon["bonusDegats"]
    agility = max(0, modifier(stats["agilite"])) if "Finesse" in weapon["proprietes"] else 0
    explosion = ((faces + 1) / 2 + agility) * faces / (faces - 1)
    return max(0.3, (sum(max(0, k + bonus) for k in range(miss + 1, faces + 1)) + explosion) / faces / 3.5)


def fit_stats(stats, total):
    """Atteint la somme 45 + niveau en gardant le profil : jamais hors de 6-24."""
    new = dict(stats)
    while sum(new.values()) != total:
        up = sum(new.values()) < total
        free = [k for k in new if (new[k] < 24 if up else new[k] > 6)]
        key = max(free, key=lambda k: (stats[k] / new[k] if up else new[k] / stats[k], stats[k]))
        new[key] += 1 if up else -1
    return new


class Balancer:
    def __init__(self, rules):
        self.rules = rules
        self.variation = {key: int(pct) / 100 for pct, keys in rules["variation"].items() for key in keys}

    def run(self, source, tier, variation=None, variant=False):
        rules, npc = self.rules, copy.deepcopy(source)
        rank, key = rules["bareme"][str(tier)], npc["id"]
        self.key, self.tier, self.rank = key, tier, rank
        share = self.variation.get(key, 0) if variation is None else variation
        old_stats, old_level = npc["stats"], npc["identity"]["niveau"]
        level = min(max(old_level, rank["niveaux"][0]), rank["niveaux"][1])
        stats = fit_stats(old_stats, 45 + level)
        self.old_stats, self.stats = old_stats, stats
        derived = npc["derived"]
        derived["initiative"] += 2 * (modifier(stats["agilite"]) - modifier(old_stats["agilite"]))
        derived["seuilPerception"] += modifier(stats["esprit"]) - modifier(old_stats["esprit"])
        old_miss = derived["seuilMiss"]
        derived["seuilMiss"] = max(1, old_miss + miss_threshold(stats["agilite"]) - miss_threshold(old_stats["agilite"]))
        npc["stats"], npc["identity"]["niveau"], npc["identity"]["tier"] = stats, level, tier

        # Vitalité
        vitality = math.floor(rank["pj"] * 200 * (1 + share) + 1e-9)
        reference = rules["pvDeReference"].get(key, derived["pvMax"])
        self.hp_ratio = vitality / reference
        corrections = {}
        if key in rules["protections"]:
            label, fraction, divisor = rules["protections"][key]
            corrections[label] = -math.floor(150 * rank["pj"] * fraction / divisor)
        else:
            for field, fraction in (("resistancesMineures", .25), ("resistancesMajeures", .5), ("immunites", 1)):
                kinds = {norm(str(item)).split(" non ")[0] for item in npc["defense"][field]}
                for label, family in (("physique", {"contondant", "percant", "tranchant"}),
                                      ("magique", {"psychique", "necrotique", "radiant", "force"})):
                    if family <= kinds or label in kinds:
                        corrections[f"{'Immunité' if fraction == 1 else 'Résistance'} {label}"] = -math.floor(150 * rank["pj"] * fraction / 4)
        regeneration = rules["regenerationParRound"].get(key, 0)
        if regeneration:
            corrections["Régénération sur 3 rounds"] = -math.floor(1.5 * regeneration * self.hp_ratio)
        usable = vitality + sum(corrections.values())
        derived["pvMax"] = max(1, math.floor(usable * derived["pvMax"] / reference))

        # Budget offensif
        names = ("action", "bonusAction", "reaction")
        counts = rank["ressources"]
        npc["resources"] = dict(zip(("actions", "bonusActions", "reactions"), counts))
        npc["passives"]["pioche"] = rank["pioche"]
        npc["legendaryBreaks"]["nombre"] = max(npc["legendaryBreaks"]["nombre"], rank["ruptures"])
        old_budget = npc["abstract"]["budgetOffensif"]
        total = rank["pj"] * 20 * (1 - share)
        self.trait_ratio = total / old_budget["global"]
        passive = min(rules["degatsPassifs"].get(key, 0) * self.trait_ratio, total * .3)
        units = {name: unit * (1 - share) * (total - passive) / total for name, unit in zip(names, rank["unites"])}
        self.units, self.old_units = units, old_budget
        self.parry = min(10, max(5, rank["parade"] + (share > 0) - (share < 0)))

        self.weapons = {w["id"]: w for w in npc["weapons"]}
        self.old_db = {i: db_equivalent(w, old_stats, old_miss) for i, w in self.weapons.items()}
        self.new_db = {i: db_equivalent(w, stats, derived["seuilMiss"]) for i, w in self.weapons.items()}
        self.rows = []
        self.capacities(npc, variant)
        for capacity in npc["capacities"]:
            self.value(capacity)
        self.traits(npc)
        npc["abstract"] = {
            "equivalentPj": rank["pj"], "budgetCaracteristiques": 45 + level, "budgetVitalite": vitality,
            "pvFinaux": usable, **({"corrections": corrections} if corrections else {}),
            "budgetOffensif": {"global": round(total, 1), **{name: round(units[name], 1) for name in names}},
            **({"degatsPassifsD6": round(passive, 1)} if passive else {}), "ecartsCapacites": self.rows,
        }
        npc["notes"] = (f"Équilibrage Cardenveil : {rank['nom']}, {rank['pj']} PJ équivalent × 200 PV et 20d6 par round, "
                        f"variation {round(share * 100):+d} % de PV compensée en dégâts.")
        return npc

    # -- Capacités ------------------------------------------------------------------------------
    def tokens(self, text, components):
        """Dés et multiples de DB du texte ; seuls ceux du champ ``damage`` comptent dans le budget."""
        plain, pending, found = norm_same(text), list(components), []
        phase_two = plain.find("p2 :")
        weapon = next((c["weaponId"] for c in components if c.get("weaponId")), next(iter(self.weapons), None))
        for match in TOKEN.finditer(text):
            if match["db"]:
                amount = float(match["db"].replace(",", "."))
                size = amount * self.old_db.get(weapon, 2)
            else:
                amount = int(match["n"])
                size = amount * (int(match["faces"]) + 1) / 2 / 3.5
            size += (int(re.search(r"\d+", match["flat"])[0]) if match["flat"] else 0) / 3.5
            mode = "DB" if match["db"] else "VB"
            # « Trois frappes de 1,5 DB » : un seul nombre écrit pour trois composantes identiques.
            linked = [c for c in pending if c["mode"] == mode and c["value"] == amount]
            unit = "db" if mode == "DB" else "d6"
            if len(re.findall(rf"(?<![\d,.]){re.escape(fmt(amount))} ?{unit}\b", plain)) > 1:
                linked = linked[:1]
            for component in linked:
                pending.remove(component)
            found.append({"match": match, "size": size, "mode": mode, "weapon": weapon, "linked": linked,
                          "heal": bool(HEAL.search(plain[:match.start()]) or re.match(r" ?(pv|hp|heal|soin|de soin)", plain[match.end():])),
                          "lasting": bool(LASTING.search(plain[match.end():])),
                          "extra": 0 <= phase_two < match.start()})
        return found

    def base(self, capacity):
        """Puissance d'origine en d6 ; un dégât répété chaque tour compte pour 2 rounds."""
        path, tokens = f"{self.key}/{capacity['id'].removesuffix('-r1').removesuffix('-r3')}", self.tokens(capacity["description"], capacity["damage"])
        harm = [t for t in tokens if not t["heal"]]
        if path in self.rules["sommeTotale"]:
            kept = harm
        else:
            kept = [t for t in harm if t["linked"]] or [t for t in harm if not t["extra"]][:1]
        for token in kept:
            token["weight"] = (2 if token["lasting"] else 1) * max(1, len(token["linked"])) * self.rules["coups"].get(path, 1)
        return sum(t["size"] * t["weight"] for t in kept), tokens

    def capacities(self, npc, variant):
        rules, items = self.rules, npc["capacities"]
        kept = []
        for item in items:
            path, code = f"{self.key}/{item['id']}", item.get("code")
            raw = norm(item["name"] + " . " + item["description"].split("\nSauvegarde")[0])
            size, _ = self.base(item)
            text = rules["textes"].get(path)
            if text:
                item["description"] = text + ("\nSauvegarde" + item["description"].split("\nSauvegarde", 1)[1]
                                              if "\nSauvegarde" in item["description"] else "")
                if not PLACE.search(text) and not TOKEN.search(text):
                    item["damage"], size = [], 0
            harm = size > 0 or bool(text and re.search(r"\{(\dx)?[DV]B\}", text))
            heal = bool(HEAL.search(raw)) or bool(re.search(r"recupere|regagne|soigne|heal|restores", raw))
            is_parry = item["usage"] == "Réaction" and bool(PARRY_NAME.search(item["id"])) or path in FLAT_GUARD
            level = (code or "N1")[-1].replace("T", "1")
            hard = next((c for c, keys in rules["controleLourd"].items() if path in keys), None)
            if path in rules["codes"]["N3"]:
                code = "N3"
            elif hard:
                code = hard
            elif path in rules["reductions"]:
                code = "N" + level
            elif path in rules["gratuites"]:
                code = "AT"
            elif is_parry and not harm:
                if self.tier < 3 and PARRY_NAME.search(item["id"]):
                    continue  # Les parades commencent aux Communs.
                rider = SOFT.search(raw) or path in FLAT_GUARD
                code = code if rider else None
            elif path in rules["assauts"]:
                code = "R" + level
            elif code and code != "AT" and not harm:
                code = "N" + level
            elif code and code[0] == "N" and harm and not is_parry and path not in rules["manoeuvres"] and "invoqu" not in raw:
                unit = self.old_units[USAGES[item["usage"]][0]] or 1
                if size / (unit * MULT[level]) >= .5 or not (SOFT.search(raw) or heal):
                    code = "R" + level
            if is_parry:
                item["_parry"] = True
            item["_hard"] = bool(hard)
            set_code(item, code)
            kept.append(item)
        items[:] = kept
        if not variant:
            self.guarantee(npc)

    def guarantee(self, npc):
        """Attaque de base gratuite partout, une R1 dès qu'il y a une R, une R3 à partir de Majeur."""
        items = npc["capacities"]
        def harmful(c):
            return c["damage"] or self.base(c)[0] > 0 or PLACE.search(c["description"])
        def assaults(level=None):
            return [c for c in items if (c.get("code") or "")[:1] == "R" and (level is None or c["code"][-1] == level)]
        def strength(c):
            return self.base(c)[0]
        attacks = [c for c in items if c["usage"] == "Action" and c.get("code") == "AT" and c["damage"]]
        model = min(attacks or [c for c in items if c["damage"]] or [None], key=lambda c: strength(c) if c else 0)
        weapon = next(iter(self.weapons), None)
        for usage, name in (("Action", "Attaque de base"), ("Bonus Action", "Attaque secondaire"), ("Réaction", "Attaque d’opportunité")):
            free = [c for c in items if c["usage"] == usage and c.get("code") == "AT"]
            if any(harmful(c) for c in free):
                continue
            component = copy.deepcopy(model["damage"][0]) if model else (
                {"mode": "DB", "value": 1, "weaponId": weapon, "damageType": self.weapons[weapon]["typeDegats"][0]} if weapon
                else {"mode": "VB", "value": 1, "damageType": "contondant"})
            reach = re.search(r"([Pp]ort[ée]e|reach|[Cc]ible [àa]) ?:? ?(\d+(?:[.,]\d+)?) ?m", model["description"]) if model else None
            kind = {"percant": "perçant", "necrotique": "nécrotique"}.get(component["damageType"], component["damageType"])
            text = f"{{{component['mode']}}} {kind}. Portée {reach[2] if reach else '1,5'} m."
            named = next((c for c in free if usage == "Réaction"), None)
            if named:
                named["description"], named["damage"] = text, [component]
                continue
            field = USAGES[usage][1]
            item = {"id": {"Action": "attaque-de-base", "Bonus Action": "attaque-secondaire", "Réaction": "attaque-d-opportunite"}[usage] + "-equilibrage",
                    "name": name, "description": text, "usage": usage, "code": "AT", "cost": {"color": None, "total": 0},
                    "resourceCost": {"actions": 0, "bonusActions": 0, "reactions": 0, field: 1},
                    "damage": [component], "save": None, "concentration": False, "_hard": False}
            if usage == "Réaction":
                item["trigger"] = "Une créature quitte sa zone de contrôle."
            items.insert(next((i for i, c in enumerate(items) if c["usage"] == usage), len(items)), item)
        if self.tier >= 4 and not assaults("3"):
            order = lambda c: (c["usage"] == "Action", strength(c))
            options = sorted(assaults("2"), key=order) or sorted(assaults("1"), key=order)
            if len(assaults()) >= 2 and (options[-1]["code"] == "R2" or len(assaults("1")) >= 2):
                set_code(options[-1], "R3")
            else:
                self.decline(items, (options or [next(c for c in items if c["usage"] == "Action" and c["code"] == "AT")])[-1], "R3", "déchaînement")
        if assaults() and not assaults("1"):
            second = sorted(assaults("2"), key=strength)
            if second and len(assaults()) >= 2:
                set_code(second[0], "R1")
            else:
                self.decline(items, (second or assaults())[0], "R1", "version simple")

    @staticmethod
    def decline(items, model, code, label):
        item = copy.deepcopy(model)
        item["id"] += "-" + code.lower()
        item["name"] += f" — {label}"
        set_code(item, code)
        items.insert(items.index(model) + 1, item)

    def dc(self, match, skill=None):
        value = int(match[2])
        same = [k for k, v in self.old_stats.items() if v == value]
        if same:
            first = ("esprit", "social") if skill in MENTAL else ("force", "agilite")
            value = self.stats[next((k for k in first if k in same), same[0])]
        return f"{match[1]} {value}"

    def scale(self, token, size):
        """Convertit une puissance en d6 vers la valeur jouée la plus proche."""
        if token["mode"] == "DB":
            unit = self.new_db.get(token["weapon"], 2)
            count = max(.5, math.floor(size / unit * 2 + .5) / 2)
            return count, count * unit, f"{fmt(count)} DB"
        count = max(1, math.floor(size + .5))
        return count, count, f"{count}d6"

    def value(self, item):
        usage, code, hard = item["usage"], item.get("code"), item.pop("_hard", False)
        parry = item.pop("_parry", False)
        text = item["description"]
        raw = norm(item["name"] + " . " + text.split("\nSauvegarde")[0])
        skill = (item.get("save") or {}).get("skill")
        unit = self.units[USAGES[usage][0]]
        budget = unit * MULT[code if code == "AT" else code[-1]] if code else unit * .5
        soft = bool(SOFT.search(CONDITION.sub("", raw)))
        drain = 3 if "autant de pv" in raw else 2 if re.search(r"moitie des degats infliges", raw) else 1
        part = 1 / drain if code == "AT" or drain > 1 else .5 if (soft or hard or (code or "N")[0] == "N") else 1
        path = f"{self.key}/{item['id']}"
        target = budget * part * (.5 if path in self.rules["invocations"] or hard else 1)
        real = None
        if (parry or usage == "Réaction" and text.startswith("Parade")) and path not in self.rules["textes"]:
            text = PARRY_VALUE.sub(lambda m: f"Parade {self.parry}" if m["whole"] else f"{m['head']}{self.parry}", text, count=1)
            item["description"] = text

        if PLACE.search(text):
            weapon = next((c["weaponId"] for c in item["damage"] if c.get("weaponId")), next(iter(self.weapons), None))
            real = 0
            components = []

            def fill(match):
                nonlocal real
                hits, mode = int(match[1] or 1), match[2]
                if mode == "SOIN":
                    return str(max(1, math.floor(budget / 2 * 3.5)))
                count, size, label = self.scale({"mode": mode, "weapon": weapon}, target / hits)
                real += size * hits
                kind = (item["damage"][0]["damageType"] if item["damage"] else next(
                    (k for k in ("contondant", "percant", "tranchant", "necrotique", "feu") if k in norm(text)),
                    self.weapons[weapon]["typeDegats"][0] if weapon else "contondant"))
                part_ = {"mode": mode, "value": count, "damageType": kind}
                components.append({**part_, "weaponId": weapon} if mode == "DB" else part_)
                return label if mode == "DB" else label + " VB"
            text = PLACE.sub(fill, text)
            if components:
                item["damage"] = components
        else:
            size, tokens = self.base(item)
            harm = [t for t in tokens if not t["heal"]]
            # Un soin joint aux dégâts coûte le double de sa valeur dans le même budget.
            cost = size + 2 * sum(t["size"] for t in tokens if t["heal"]) + (
                2 * sum(int(m[1]) for m in HP.finditer(text) if int(m[1]) > 1 and HEAL.search(norm_same(text[:m.start()]))) / 3.5 if size else 0)
            target = target * size / cost if size else target
            factor = target / size if size else self.units[USAGES[usage][0]] / (self.old_units[USAGES[usage][0]] or unit)
            pieces, cursor, done = [], 0, 0
            for token in tokens:
                match = token["match"]
                wanted = budget / 2 if token["heal"] and not harm else token["size"] * factor
                count, reached, label = self.scale(token, wanted)
                for component in token["linked"]:
                    component["value"] = count
                done += reached * token.get("weight", 0)
                pieces += [text[cursor:match.start()], label + (match["vb"] or "")]
                if match["close"] and not match["par"]:
                    pieces.append(")")
                cursor = match.end()
            text = "".join(pieces) + text[cursor:]
            if done:
                real = done
            if not parry:
                harmless = not harm

                def hit_points(match):
                    amount = int(match[1])
                    if amount <= 1:
                        return match[0]
                    before = norm_same(text[:match.start()])
                    if harmless and GAIN.search(before):
                        amount = budget / 2 * 3.5
                    elif HEAL.search(before):
                        amount *= factor
                    else:
                        amount *= self.hp_ratio
                    return f"{max(1, math.floor(amount))}{match[2]}"
                text = HP.sub(hit_points, text)
        item["description"] = DC.sub(lambda m: self.dc(m, skill), text)
        if item.get("trigger"):
            item["trigger"] = DC.sub(lambda m: self.dc(m, skill), item["trigger"])
        if item.get("save"):
            item["save"]["dc"] = int(self.dc(re.match(r"(DC) (\d+)", f"DC {item['save']['dc']}"), skill)[3:])
        if real is not None and code:
            self.rows.append({"name": item["name"], "tier": code, "cibleD6": round(target, 1), "reelD6": round(real, 1),
                              "ecartD6": round(real - target, 1)})

    # -- Passifs --------------------------------------------------------------------------------
    def passive_text(self, text, hp):
        def dice(match):
            if match["db"]:
                return match[0]
            size = int(match["n"]) * (int(match["faces"]) + 1) / 2 / 3.5 + (int(re.search(r"\d+", match["flat"])[0]) if match["flat"] else 0) / 3.5
            close = ")" if match["close"] and not match["par"] else ""
            return f"{max(1, math.floor(size * self.trait_ratio + .5))}d6{match['vb'] or ''}{close}"
        text = TOKEN.sub(dice, text)
        text = HP.sub(lambda m: m[0] if int(m[1]) <= 1 else f"{max(1, math.floor(int(m[1]) * self.hp_ratio))}{m[2]}", text)
        text = re.sub(r"\{PV(\d*)\}", lambda m: str(math.floor(hp * int(m[1] or 100) / 100)), text)
        return DC.sub(self.dc, text)

    def traits(self, npc):
        rules, hp, kept = self.rules["traits"], npc["derived"]["pvMax"], []
        totem = self.rules["totems"].get(self.key)
        for trait in npc["passives"]["traits"]:
            name = trait["nom"]
            text = rules.get(f"{self.key}/{name}", rules.get(name, trait["description"]))
            if text is None or totem and name == totem[0]:
                continue
            kept.append({"nom": self.passive_text(name, hp), "description": self.passive_text(text, hp)})
        npc["passives"]["traits"] = kept
        if totem:
            npc["totem"] = {"nom": totem[0], "description": self.passive_text(totem[1], hp)}


def norm_same(text):
    """Comme ``norm`` mais sans changer la longueur, pour garder les positions."""
    return "".join((unicodedata.normalize("NFD", c)[0] if ord(c) > 127 else c) for c in text).lower()


def set_code(item, code):
    item.pop("code", None)
    if code:
        item["code"] = code
    paid = code and code != "AT"
    item["cost"] = {"color": ("red" if code[0] == "R" else "black") if paid else None, "total": COST[code[-1]] if paid else 0}


def build():
    rules, catalogue = read("equilibrage.json"), read("catalogue.json")
    sources = {source["id"]: source for source in read("creatures.json")}
    balancer = Balancer(rules)
    creatures, variants = [], {}
    for row in catalogue["creatures"]:
        creatures.append(balancer.run(sources[row["id"]], row["tier"]))
        for merged in row["sourcesFusionnees"]:
            variants[merged["id"]] = balancer.run(sources[merged["id"]], row["tier"], balancer.variation.get(row["id"], 0), variant=True)
    return {"creatures": creatures, "variantes": list(variants.values())}


if __name__ == "__main__":
    result = build()
    (HERE / "equilibre.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(len(result["creatures"]), "créatures,", len(result["variantes"]), "variantes")
