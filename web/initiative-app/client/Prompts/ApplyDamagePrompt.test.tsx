import * as ko from "knockout";
import { DefaultCardenveilCreature } from "../../common/CardenveilCreature";
import { ApplyDamagePrompt } from "./ApplyDamagePrompt";

test("applique et journalise les dégâts mitigés propres à chaque cible", () => {
  const creature = DefaultCardenveilCreature();
  creature.combat.parade = 3;
  creature.combat.passiveArmor = 5;
  creature.combat.deflection = 2;
  creature.combat.resistances = [" Feu "];
  const applyDamage = jest.fn();
  const target: any = {
    Name: () => "Golem",
    ApplyDamage: applyDamage,
    Combatant: {
      StatBlock: () => ({ Cardenveil: creature }),
      TemporaryHP: ko.observable(4),
      CurrentHP: ko.observable(30)
    }
  };
  const logHpChange = jest.fn();
  const logDetail = jest.fn();
  const prompt = ApplyDamagePrompt([target], "20", logHpChange, logDetail);

  const submitted = prompt.onSubmit!({
    damageAmount: "20",
    automaticMitigation: true,
    ignoreParade: false,
    ignoreArmor: false,
    ignoreDeflection: false,
    finalDamage: "",
    damageType: "FEU"
  } as any, {} as any);

  expect(submitted).toBe(true);
  expect(applyDamage).toHaveBeenCalledWith("5");
  expect(logHpChange).toHaveBeenCalledWith(5, "Golem");
  expect(logHpChange).not.toHaveBeenCalledWith(20, "Golem");
  expect(logDetail).toHaveBeenCalledWith(expect.stringContaining("10 après Déflexion"));
  expect(logDetail).toHaveBeenCalledWith(expect.stringContaining("4 PV temporaires, 1 PV"));
});
