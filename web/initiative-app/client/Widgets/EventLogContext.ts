import * as React from "react";

export type AddEvent = (event: string, undo?: () => void) => void;

export const EventLogContext = React.createContext<AddEvent | undefined>(
  undefined
);
