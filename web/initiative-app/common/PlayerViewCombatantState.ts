import { TagState } from "./CombatantState";

export type PlayerViewHealthState =
  | "healthy"
  | "hurt"
  | "wounded"
  | "critical"
  | "bloodied"
  | "defeated";

export interface PlayerViewCombatantState {
  Name: string;
  HPDisplay: string;
  HPColor: string;
  HealthState?: PlayerViewHealthState;
  Initiative: number;
  Id: string;
  Tags: TagState[];
  IsPlayerCharacter: boolean;
  ImageURL: string;
  AC?: number;
  Color?: string;
  ReactionsSpent?: number;
  CardenveilDetails?: {
    stats?: Record<string, { score: number; modifier: number }>;
    abilities?: Array<{ id: string; name: string; description?: string; actionType: string; tier: number }>;
    effects?: Array<{ id: string; name: string; duration: number | null }>;
  };
}
