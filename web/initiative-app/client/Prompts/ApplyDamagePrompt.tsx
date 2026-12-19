import { lastDamageSource } from "../Components/DiceDisplay";
import {initiativeUi} from "../Components/InitiativeUi";
import { Field } from "formik";
import * as React from "react";

import { CombatantViewModel } from "../Combatant/CombatantViewModel";
import { PromptProps } from "./PendingPrompts";
import { StandardPromptLayout } from "./StandardPromptLayout";
import { hasDamageType, mitigateDamage } from "../CardenveilRules/EncounterRules";

interface ApplyDamageModel {
  damageAmount: string;
  temporary?:boolean;
  automaticMitigation: boolean;
  ignoreParade: boolean;
  ignoreArmor: boolean;
  ignoreDeflection: boolean;
  finalDamage: string;
  damageType: string;
}

export const ApplyDamagePrompt = (
  combatantViewModels: CombatantViewModel[],
  suggestedDamage: string,
  logHpChange: (damage: number, combatantNames: string) => void,
  logDetail?: (message: string, undo?: () => void) => void
): PromptProps<ApplyDamageModel> => {
  const combatantNames = combatantViewModels.map(c => c.Name()).join(", ");
  return {
    className:"initiative-hp-prompt",
    onSubmit: (model: ApplyDamageModel) => {
      const damageAmount = Math.floor(Number(model.damageAmount));
      if (isNaN(damageAmount)) {
        return false;
      }

      combatantViewModels.forEach(c => {
        const undo = c.Combatant.Encounter?.checkpoint?.();
        if(model.temporary){
          c.ApplyTemporaryHP(Math.abs(damageAmount));
          logDetail?.(c.Name()+" · PV temporaires +"+c.Combatant.TemporaryHP(),undo);
          return;
        }
        const creature = c.Combatant.StatBlock().Cardenveil;
        let applied = damageAmount;
        if(creature && damageAmount>0 && window.CardenveilAtelier && !model.automaticMitigation){
          const api=window.CardenveilAtelier;
          const source:any=creature.sourceCharacter;
          const armor=creature.instanceEdits?.armor ?? (source?api.combatStats({...source,derived:{...source.derived,pvActuels:c.Combatant.CurrentHP()}}).armure:creature.combat.passiveArmor);
          applied=api.impact(damageAmount,initiativeUi().armor?armor:0,0,model.damageType).damage;
        }else if (creature && model.automaticMitigation && damageAmount > 0) {
          const result = mitigateDamage({ amount: damageAmount,
            temporaryHp: c.Combatant.TemporaryHP(), currentHp: c.Combatant.CurrentHP(),
            parade: creature.combat.parade, armor: creature.combat.passiveArmor,
            deflection: creature.combat.deflection,
            resistance: hasDamageType(creature.combat.resistances, model.damageType),
            vulnerability: hasDamageType(creature.combat.vulnerabilities, model.damageType),
            immune: hasDamageType(creature.combat.immunities, model.damageType),
            ignoreParade: model.ignoreParade, ignoreArmor: model.ignoreArmor,
            ignoreDeflection: model.ignoreDeflection });
          const manualFinal = parseInt(model.finalDamage);
          applied = model.finalDamage === "" || isNaN(manualFinal) ? result.finalDamage : Math.max(0, manualFinal);
          const temporaryAbsorbed = Math.min(c.Combatant.TemporaryHP(), applied);
          const hpDamage = applied - temporaryAbsorbed;
          const override = applied !== result.finalDamage ? " · correction MJ" : "";
          logDetail?.(`${c.Name()} : ${result.incoming} reçus → ${result.afterParade} après Parade → ${result.afterArmor} après Armure → ${result.afterDeflection} après Déflexion → **${applied} dégâts finaux** (${temporaryAbsorbed} PV temporaires, ${hpDamage} PV)${override}.`);
        }
        c.ApplyDamage(String(applied));
        if (logDetail && creature && !model.automaticMitigation) logDetail(`${c.Name()} · ${applied>0?"−":"+"}${Math.abs(applied)} PV · ${c.Combatant.CurrentHP()}/${c.Combatant.MaxHP()}`, undo);
        else logHpChange(applied, c.Name());
        const ui=initiativeUi();
        if(ui.sound)window.CardenveilAtelier?.sound(applied<0?"heal":"heavy",ui.volume).catch(()=>{});
      });
      return true;
    },

    initialValues: { damageAmount: suggestedDamage, temporary:false, automaticMitigation: false,
      ignoreParade: false, ignoreArmor: false, ignoreDeflection: false,
      finalDamage: "", damageType: "" },

    autoFocusSelector: ".autofocus",

    children: (
      <StandardPromptLayout
        className="p-apply-damage"
        label={`${combatantNames}`}
      >
        <Field type="number" required step="any" aria-label="Valeur des PV" className="autofocus" name="damageAmount" />
        {lastDamageSource && <small>{lastDamageSource}</small>}
        <details><summary>Options</summary>
          <label><Field type="checkbox" name="temporary"/> PV temporaires</label>
          <Field as="select" name="damageType" aria-label="Type de dégâts"><option value="">Ordinaire</option><option value="psychique">Psychique</option></Field>
        </details>
      </StandardPromptLayout>
    )
  };
};
