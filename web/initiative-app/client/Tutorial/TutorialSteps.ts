import * as _ from "lodash";

interface Position {
  left: number;
  top: number;
}

export interface TutorialStep {
  Message: string;
  RaiseSelector: string;
  AwaitAction?: string;
  CalculatePosition: (elements: NodeListOf<HTMLElement>) => Position;
}

function getLocation(element: HTMLElement) {
  if (!element) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  return element.getBoundingClientRect();
}

export const TutorialSteps: TutorialStep[] = [
  {
    Message:
      "Commencez par ajouter des créatures. <strong>Cliquez sur une créature</strong> de la bibliothèque pour l'ajouter à la rencontre.",
    RaiseSelector: ".left-column, .prompt, .combatants",
    CalculatePosition: elements => {
      const location = getLocation(elements.item(0));
      const left = location.left + location.width + 10;
      const top = location.top + 200;
      return { left, top };
    }
  },
  {
    Message:
      "Pour ajouter les personnages joueurs, choisissez l'onglet <strong>Personnages</strong> de la bibliothèque.",
    RaiseSelector: ".libraries .c-tabs .c-tab",
    AwaitAction: "SelectCharactersTab",
    CalculatePosition: elements => {
      const element = _.last(elements);
      const location = getLocation(element);
      const left = location.left + location.width + 10;
      const top = location.top + 5;
      return { left, top };
    }
  },
  {
    Message:
      "Importez une fiche Cardenveil JSON depuis les paramètres, ou <strong>créez un personnage</strong> dans la bibliothèque.",
    RaiseSelector: ".left-column, .combatants",
    CalculatePosition: elements => {
      const location = getLocation(elements[0]);
      const left = location.left + location.width + 10;
      const top = location.top + 200;
      return { left, top };
    }
  },
  {
    Message:
      "Appuyez sur « alt-r » ou <strong>Démarrer la rencontre</strong> pour lancer les initiatives des PNJ.",
    RaiseSelector: ".c-button--start-encounter",
    AwaitAction: "ShowInitiativeDialog",
    CalculatePosition: elements => {
      const element = _.last(elements);
      const location = getLocation(element);
      const left = location.left + location.width + 10;
      const top = location.top + 5;
      return { left, top };
    }
  },
  {
    Message:
      "Validez les initiatives proposées ou corrigez-les manuellement avant de continuer.",
    RaiseSelector: ".prompt",
    AwaitAction: "CompleteInitiativeRolls",
    CalculatePosition: elements => {
      let element;
      elements.forEach(e => {
        if (e.classList.contains("combat-footer")) {
          element = e;
        }
      });
      const location = getLocation(element);
      const left = location.left;
      const top =
        location.top -
        (document.getElementsByClassName("tutorial")[0].clientHeight || 0 + 10);
      return { left, top };
    }
  },
  {
    Message:
      "Cliquez sur un combattant pour le sélectionner. Maintenez Ctrl pour une sélection multiple.",
    RaiseSelector: ".combatants, .right-column",
    CalculatePosition: elements => {
      const element = elements[0];
      const location = getLocation(element);
      const left = location.left + 5;
      const top = location.top + location.height + 10;
      return { left, top };
    }
  },
  {
    Message:
      "Utilisez « Appliquer des dégâts » sur les cibles sélectionnées. Une valeur négative applique des soins.",
    RaiseSelector: ".combatants, .c-button--apply-damage, .prompts, .prompt",
    AwaitAction: "ApplyDamage",
    CalculatePosition: elements => {
      const element = elements[0];
      const location = getLocation(element);
      const left = location.left + location.width + 10;
      const top = location.top + 5;
      return { left, top };
    }
  },
  /*{
        Message: "Press 'n' or click 'Next Turn' to advance the tracker. The active combatant's statblock is displayed for convenience.",
        RaiseSelector: ".c-button--next-turn, .left-column, .combatants",
        CalculatePosition: elements => {
            const element = elements.first();
            const left = location.left + element.outerWidth() + 10;
            const top = location.top + 5;
            return { left, top };
        }
    },*/
  {
    Message:
      "Ouvrez les <strong>Paramètres</strong> pour les raccourcis, imports et options, ou terminez ce tutoriel.",
    RaiseSelector: ".c-button--settings",
    AwaitAction: "ShowSettings",
    CalculatePosition: elements => {
      const element = _.last(elements);
      const location = getLocation(element);
      const left = location.left + location.width + 10;
      const top = location.top + 5;
      return { left, top };
    }
  }
];
