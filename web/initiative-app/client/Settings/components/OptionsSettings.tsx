import {InitiativeOptions} from "../../Components/InitiativeUi";
import * as React from "react";

import { HpVerbosityOption } from "../../../common/PlayerViewSettings";
import {
  AutoGroupInitiativeOption,
  AutoRerollInitiativeOption,
  PostCombatStatsOption,
  CardenveilRuleOptions,
  LanguageOptions
} from "../../../common/Settings";
import { Info } from "../../Components/Info";
import { Dropdown } from "./Dropdown";
import { Toggle } from "./Toggle";
import { DisplaysToggle } from "./DisplaysToggle";
import { DisplaysToggleHeader } from "./DisplaysToggle";

export function OptionsSettings(props: {
  goToEpicInitiativeSettings: () => void;
}) {
  return (
    <div className="tab-content options">
      <h3>Langue</h3>
      <Dropdown
        fieldName="Cardenveil.Language"
        options={LanguageOptions}
        optionLabels={{ fr: "Français", en: "English" }}
      >
        Langue de l'interface (appliquée au prochain rechargement)
      </Dropdown>
      <InitiativeOptions/>
      <h3>Règles Cardenveil</h3>
      <p>
        Ces options rendent explicites les arbitrages encore divergents dans les
        documents. Les valeurs par défaut évitent toute automatisation
        irréversible.
      </p>
      <Dropdown
        fieldName="Cardenveil.ArmorProfile"
        options={CardenveilRuleOptions.ArmorProfile}
      >
        Profil d'Armure
      </Dropdown>
      <Dropdown
        fieldName="Cardenveil.TierAvailability"
        options={CardenveilRuleOptions.TierAvailability}
      >
        Disponibilité T1–T4
      </Dropdown>
      <Dropdown
        fieldName="Cardenveil.NpcBonusAction"
        options={CardenveilRuleOptions.NpcBonusAction}
      >
        Bonus actions des PNJ
      </Dropdown>
      <Dropdown
        fieldName="Cardenveil.NegativeFormula"
        options={CardenveilRuleOptions.NegativeFormula}
      >
        Formules nulles ou négatives
      </Dropdown>
      <Dropdown
        fieldName="Cardenveil.LegendaryBreaks"
        options={CardenveilRuleOptions.LegendaryBreaks}
      >
        Ruptures légendaires
      </Dropdown>
      <Dropdown
        fieldName="Cardenveil.MultiplierRounding"
        options={CardenveilRuleOptions.MultiplierRounding}
        optionLabels={{
          nearest: "Arrondi mathématique",
          floor: "Arrondi inférieur",
          ceil: "Arrondi supérieur",
          truncate: "Troncature"
        }}
      >
        Arrondi de N × modificateur
      </Dropdown>
      <h3>Règles générales</h3>
      <Toggle fieldName="Rules.RollMonsterHp">
        Lancer les PV des combattants depuis leur fiche
        <Info>
          Lors de l'ajout depuis la bibliothèque, le maximum de PV est généré
          avec la formule de dés indiquée sur la fiche.
        </Info>
      </Toggle>
      <Toggle fieldName="Rules.EnableBossAndMinionHP">
        Afficher les boutons Boss et Serviteur
        <Info>
          Survolez ou prévisualisez une créature dans la bibliothèque. Le pion
          l'ajoute comme serviteur à 1 PV et le roi avec ses PV maximaux.
        </Info>
      </Toggle>
      <Toggle fieldName="Rules.AllowNegativeHP">
        Autoriser les points de vie négatifs
      </Toggle>
      <Toggle fieldName="Rules.AutoCheckConcentration">
        Proposer les tests de concentration
        <Info>
          Si un combattant porte l'étiquette « Concentrating », les dégâts
          proposent un test de concentration et permettent de retirer
          l'étiquette.
        </Info>
      </Toggle>
      <Dropdown
        fieldName="Rules.AutoGroupInitiative"
        options={AutoGroupInitiativeOption}
      >
        Grouper les initiatives
        <Info>
          Les membres d'un groupe conservent la même initiative. Le groupement
          peut se faire par nom ou par camp, puis être dissocié
          individuellement.
        </Info>
      </Dropdown>
      <Dropdown
        fieldName="Rules.AutoRerollInitiative"
        options={AutoRerollInitiativeOption}
      >
        Relancer l'initiative à la fin de chaque round
      </Dropdown>

      <DisplaysToggleHeader />
      <DisplaysToggle fieldName="DisplayRoundCounter">
        Compteur de rounds
      </DisplaysToggle>
      <DisplaysToggle fieldName="DisplayTurnTimer">
        Chronomètre de tour
      </DisplaysToggle>
      <Toggle fieldName="PlayerView.DisplayCombatantColor">
        Couleurs des combattants dans la vue joueurs
        <Info>
          Les pastilles dans la liste d’initiative permettent de choisir les
          couleurs.
        </Info>
      </Toggle>
      <DisplaysToggle fieldName="DisplayReactionTracker">
        Suivi des réactions
      </DisplaysToggle>
      <DisplaysToggle
        fieldName="DisplayPortraits"
        requireEpicTierForPlayerViewToggle
      >
        Portraits
      </DisplaysToggle>

      <h3>Vue rencontre</h3>
      <Toggle fieldName="TrackerView.DarkMode">Mode sombre</Toggle>
      <Toggle fieldName="TrackerView.DisplayDifficulty">
        Afficher la difficulté de la rencontre
        <Info>
          Cette estimation héritée d'Improved Initiative utilise les règles du
          Dungeon Master's Guide et suppose quatre PJ si aucun n'est présent.
        </Info>
      </Toggle>
      <Toggle fieldName="TrackerView.DisplayHPBar">
        Afficher la barre de PV du personnage actif ou sélectionné
        <Info>
          Affiche un indicateur de PV pour les combattants sélectionnés et
          actifs.
        </Info>
      </Toggle>
      <Toggle fieldName="TrackerView.DisplayRestoreCombatants">
        Afficher la proposition de restauration des combattants
        <Info>
          Cette proposition permet de restaurer facilement un combattant retiré.
        </Info>
      </Toggle>
      <Dropdown
        fieldName="TrackerView.PostCombatStats"
        options={PostCombatStatsOption}
      >
        Afficher le résumé statistique après le combat
        <Info>
          Inclut le temps écoulé et le temps moyen par tour pour les PJ et le
          MJ.
        </Info>
      </Dropdown>

      <h3>Vue joueurs</h3>
      <Toggle fieldName="PlayerView.DarkMode">Mode sombre</Toggle>
      <Dropdown
        fieldName="PlayerView.MonsterHPVerbosity"
        options={HpVerbosityOption}
      >
        Niveau de détail des PV des créatures et PNJ
        <Info>
          Contrôle les informations révélées. L'étiquette colorée passe du vert
          au rouge et peut laisser deviner le pourcentage exact de PV.
        </Info>
      </Dropdown>
      <Dropdown
        fieldName="PlayerView.PlayerHPVerbosity"
        options={HpVerbosityOption}
      >
        Niveau de détail des PV des PJ
      </Dropdown>
      <Toggle fieldName="PlayerView.HideMonstersOutsideEncounter">
        Masquer les créatures et PNJ jusqu'au début de la rencontre
      </Toggle>
      <Toggle fieldName="PlayerView.AllowPlayerSuggestions">
        Autoriser les joueurs à suggérer dégâts et soins
        <Info>
          Les joueurs peuvent cliquer sur les PV pour proposer des dégâts ou,
          avec une valeur négative, des soins. Le MJ garde la validation finale.
        </Info>
      </Toggle>
      <Toggle fieldName="PlayerView.ActiveCombatantOnTop">
        Combattant actif en tête
        <Info>
          Place les combattants actifs et à venir en premier avec un marqueur de
          fin de round.
        </Info>
      </Toggle>
      <p>
        {"Options supplémentaires de la vue joueurs disponibles avec "}
        <a href="#" onClick={props.goToEpicInitiativeSettings}>
          Epic Initiative
        </a>
      </p>
    </div>
  );
}
