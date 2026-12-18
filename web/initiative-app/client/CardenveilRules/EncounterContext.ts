import * as React from "react";

export const CardenveilEncounterContext = React.createContext<{ round: number; encounter?: import("../Encounter/Encounter").Encounter }>({ round: 1 });
