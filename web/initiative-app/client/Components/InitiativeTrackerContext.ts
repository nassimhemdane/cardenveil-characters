import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
export const InitiativeTrackerContext =
  React.createContext<TrackerViewModel>(null);
