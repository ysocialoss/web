import type { StageKind } from "./events-api";

export const stageSummary: Record<StageKind, string> = {
  info: "Get ready, the next stage starts soon.",
  submission: "Send in your best entry before time runs out.",
  review: "Entries are closed while the team reviews them.",
  voting: "Browse the entries and vote for your favorites.",
  results: "The results are in. See who won.",
};

export const stageCaption: Record<StageKind, string> = {
  info: "until the next stage starts",
  submission: "until submissions close",
  review: "until the review ends",
  voting: "until voting closes",
  results: "until the results close",
};
