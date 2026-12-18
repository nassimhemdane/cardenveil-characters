import { Field } from "formik";
import * as React from "react";

import { probablyUniqueString } from "../../common/Toolbox";
import { Dice } from "../Rules/Dice";
import { RollResult } from "../Rules/RollResult";
import { PromptProps } from "./PendingPrompts";
import { StandardPromptLayout } from "./StandardPromptLayout";
import { DisplayedRoll } from "../Components/DiceDisplay";

interface RollDiceModel {
  diceExpression: string;
  exploding: boolean;
  criticalThreshold: string;
}

export const RollDicePrompt = (
  rollDiceExpression: (expression: string) => void
): PromptProps<RollDiceModel> => {
  const fieldLabelId = probablyUniqueString();
  return {
    onSubmit: (model: RollDiceModel) => {
      if (!model.diceExpression) {
        rollDiceExpression("1d20");
        return true;
      }
      const expression = model.exploding
        ? model.diceExpression.replace(/!\d*/, "") +
          `!${model.criticalThreshold || ""}`
        : model.diceExpression;
      const isLegalExpression = Dice.ValidDicePattern.test(expression);
      if (!isLegalExpression) {
        return false;
      }

      rollDiceExpression(expression);
      return true;
    },

    initialValues: {
      diceExpression: "",
      exploding: false,
      criticalThreshold: ""
    },

    autoFocusSelector: ".autofocus",

    children: (
      <StandardPromptLayout className="p-roll-dice" label="Jet Cardenveil :">
        <Field
          id={fieldLabelId}
          className="autofocus"
          name="diceExpression"
          placeholder="1d20"
        />
        <label>
          <Field type="checkbox" name="exploding" /> Dé explosif
        </label>
        <label>
          Seuil critique{" "}
          <Field
            type="number"
            name="criticalThreshold"
            placeholder="maximum du dé"
          />
        </label>
      </StandardPromptLayout>
    )
  };
};

export function diceResult(result: RollResult, formula: string, reroll: () => void): DisplayedRoll {
  const rolls = [...result.Rolls, ...result.Explosions];
  return {
    label: "Jet de dés",
    formula,
    rolls,
    diceTypes: rolls.map(() => result.DieSize),
    total: result.Total,
    keptCount: result.Rolls.length,
    breakdown: [`Modificateur : ${result.Modifier}`],
    reroll
  };
}
