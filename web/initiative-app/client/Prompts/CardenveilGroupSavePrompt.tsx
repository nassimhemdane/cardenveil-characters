import * as React from "react";
import { Field } from "formik";
import { CombatantViewModel } from "../Combatant/CombatantViewModel";
import { resolveGroupSavingThrow } from "../CardenveilRules/GroupSavingThrow";
import { PromptProps } from "./PendingPrompts";
import { StandardPromptLayout } from "./StandardPromptLayout";
import { publishRollResult } from "../Components/DiceDisplay";

interface GroupSaveModel { skill: string; customSkill: string; dc: string; manualBonus: string; }

export function CardenveilGroupSavePrompt(
  combatants: CombatantViewModel[], addEvent: (message: string) => void
): PromptProps<GroupSaveModel> {
  return {
    initialValues: { skill: "acrobaties", customSkill: "", dc: "10", manualBonus: "" },
    autoFocusSelector: "[name=dc]",
    onSubmit: model => {
      const dc = Number(model.dc);
      if (!Number.isFinite(dc)) return false;
      const skill = model.skill === "personnalisee" ? (model.customSkill.trim() || "personnalisee") : model.skill;
      const manualBonus = model.manualBonus === "" ? undefined : Number(model.manualBonus);
      const targets = combatants.flatMap(viewModel => {
        const creature = viewModel.Combatant.StatBlock().Cardenveil;
        return creature ? [{ id: viewModel.Combatant.Id, name: viewModel.Name(), creature }] : [];
      });
      const results = resolveGroupSavingThrow(targets, skill, dc,
        manualBonus !== undefined && Number.isFinite(manualBonus) ? manualBonus : undefined);
      results.forEach(result=>publishRollResult({actor:result.name,label:`Sauvegarde · ${skill}`,formula:`1d20 ${result.bonus>=0?'+':''}${result.bonus}`,rolls:[result.die],diceTypes:[20],total:result.total,unit:result.success?'RÉUSSITE':'ÉCHEC',breakdown:[`Seuil : ${dc}`,`Bonus : ${result.bonus}`]}));
      addEvent(`Sauvegarde de groupe **${skill} · DC ${dc}** — ${results.map(result =>
        `${result.name}: d20 ${result.die} ${result.bonus >= 0 ? "+" : "−"} ${Math.abs(result.bonus)} = ${result.total} (${result.success ? "réussite" : "échec"})`
      ).join(" ; ")}`);
      return true;
    },
    children: <StandardPromptLayout label="Sauvegarde Cardenveil pour les cibles sélectionnées">
      <Field component="select" name="skill">
        <option value="athletisme">Athlétisme · Force</option>
        <option value="acrobaties">Acrobaties · Agilité</option>
        <option value="arcanes">Arcanes · Esprit</option>
        <option value="perspicacite">Perspicacité · Social</option>
        <option value="resilience">Résilience · Force</option>
        <option value="personnalisee">Personnalisée</option>
      </Field>
      <Field name="customSkill" placeholder="Compétence personnalisée" />
      <Field type="number" name="dc" aria-label="DC" />
      <Field type="number" name="manualBonus" placeholder="Bonus manuel commun (facultatif)" />
    </StandardPromptLayout>
  };
}
