"""Install Dān Xiāo’s reviewed English prose offline, preserving all numerical mechanics."""
import hashlib
import json
from pathlib import Path
import re
from translate_site import strings

ROOT = Path(__file__).resolve().parents[1]
ENGLISH = [
    '0.5 BD per stack (maximum 2 BD)',
    '1 BD',
    '2.5 BD',
    '3d6 healing per stack (maximum 12d6)',
    'Acrobatics — DC 14 + surcharge',
    'Acrobatics — DC 18 + surcharge',
    'Ascension',
    'Athletics — DC 18 + surcharge',
    'None',
    'No additional save',
    'Bloodflame',
    'Lock 1 card to activate the Totem. Every attack and every parry triggers an AOE within his Zone of Control. HP 100 %: 0 stack, 0 damage, 0 self-damage. HP 75–99 %: 1 stack, 1d6 AOE, 2 self-damage. HP 50–74 %: 2 stacks, 2d6 AOE, 4 self-damage. HP 26–49 %: 3 stacks, 3d6 AOE, 6 self-damage. HP 0–25 %: 4 stacks, 4d6 AOE, 8 self-damage. Bloodflame damage is included in base damage (BD). Bloodflame cannot reduce his HP below 1.',
    'Bonus Action · Concentration',
    'Tanned',
    'This agile fighter uses his Bloodflame totem to deal growing area damage based on his own wounds, while controlling the battlefield with reactions and crowd-control abilities.',
    'Short-tempered',
    'Pit fighter/Gladiator',
    'Counter',
    "Base cost: 12 · Reduced cost: 4 (−8)\n\nBonus Action\n\nFlies over enemies for 15 m without provoking opportunity attacks. Can make one attack, with advantage, during this movement.\n\nIncantation: Agility (18)\n\nSave: None\n\nValue: 1 attack with advantage",
    'Base cost: 13 · Reduced cost: 9 (−4)\n\nReaction\n\nTriggers his Bloodflame, takes its self-damage and blinds enemies within a 5 m radius for 1 round.\n\nIncantation: Spirit (14)\n\nSave: Acrobatics — DC 14 + surcharge\n\nValue: Bloodflame damage based on stacks',
    'Base cost: 14 · Reduced cost: 6 (−8)\n\nAction\n\n7 m dash. Lifts the creatures hit until the end of the round, then knocks them prone. They keep their actions, cannot make Athletics saves while levitating, and attacks against them have advantage.\n\nIncantation: Agility (18)\n\nSave: Athletics — DC 18 + surcharge\n\nValue: 1 BD',
    'Base cost: 15 · Reduced cost: 11 (−4)\n\nReaction\n\nBecomes immortal until the end of the round. Heals at the start of the next round. The number of stacks used is the one at the moment of activation.\n\nIncantation: Spirit (14)\n\nSave: None\n\nValue: 3d6 healing per stack (maximum 12d6)',
    'Base cost: 16 · Reduced cost: 12 (−4)\n\nBonus Action · Concentration\n\nSummons a second sword that strikes on every basic attack and also triggers the Bloodflame.\n\nIncantation: Spirit (14)\n\nSave: No additional save\n\nValue: 0.5 BD per stack (maximum 2 BD)',
    'Base cost: 16 · Reduced cost: 12 (−4)\n\nBonus Action · Concentration\n\nCauses panic within a 3 m radius for 1 round whenever he attacks or is attacked. All his abilities also cause panic while he concentrates.\n\nIncantation: Spirit (14)\n\nSave: Insight — DC 14 + surcharge\n\nValue: Panic',
    'Base cost: 17 · Reduced cost: 9 (−8)\n\nAction\n\nDeals AOE damage within a 5 m radius. A successful save lets the target dodge.\n\nIncantation: Agility (18)\n\nSave: Acrobatics — DC 18 + surcharge\n\nValue: 2.5 BD',
    "Base cost: 18 · Reduced cost: 10 (−8)\n\nReaction\n\nTargeted melee: redirected within his Zone of Control. AOE melee: becomes targeted, damage halved. Targeted projectile: intercepted and redirected at its initial range. AOE projectile: triggers at the interception point, his own damage halved. Leap: Athletics roll ÷ 4 m.\n\nIncantation: Agility (18)\n\nSave: Depends on the initial attack\n\nValue: Damage of the initial attack",
    'Dangerous and uncontrollable',
    'Damage of the initial attack',
    'Bloodflame damage based on stacks',
    'Dān Xiāo (丹霄)',
    'Dān Xiāo is a short-tempered and dangerous half-elf, a former pit fighter and gladiator whose first goal is to survive.',
    'Blinding Blaze',
    'Blood Burst',
    'Scrapes the ground with his foot in social situations',
    'Immortality',
    'Blood Blade',
    'Panic',
    'Insight — DC 14 + surcharge',
    'Depends on the initial attack',
    'His body is covered in scars',
    'Survive',
    'Flyover',
    'Blood Terror',
    'advantage',
]


def main():
    """Apply reviewed translations only when the exact expected missing entries are present."""
    directory = ROOT / 'web/i18n'
    data = json.loads((ROOT / 'web/public/data/characters.json').read_text(encoding='utf-8'))
    character = next(c for c in data if c['id'] == 'dan-xiao')
    path = directory / 'characters.en.json'
    translations = json.loads(path.read_text(encoding='utf-8'))
    missing = sorted(set(strings(character)) - translations.keys())
    if missing:
        assert len(missing) == len(ENGLISH) == 44, len(missing)
        for before, after in zip(missing, ENGLISH, strict=True):
            numbers = lambda s: sorted(re.findall(r'\d+(?:[.,]\d+)?', s.replace(',', '.')))
            assert numbers(before) == numbers(after), before
            translations[before] = after
        path.write_text(json.dumps(translations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    hashes_path = directory / 'characters.sources.json'
    hashes = json.loads(hashes_path.read_text(encoding='utf-8'))
    hashes['dan-xiao'] = hashlib.sha256(json.dumps(character, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    hashes_path.write_text(json.dumps(hashes, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Dān Xiāo: English translation ready; all numerical values preserved.')


if __name__ == '__main__':
    main()
