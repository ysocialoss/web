export const pronounPresets = ["she/her", "he/him", "they/them", "any"] as const;
export type PronounChoice = "skip" | (typeof pronounPresets)[number] | "custom";

export function pronounsFor(choice: PronounChoice, custom: string) {
  if (choice === "skip") return "";
  if (choice === "custom") return custom.trim();
  return choice;
}

export const feedDataUsed = ["Posts you see and open", "Likes, replies, follows and votes", "Phone or desktop"];
export const feedDataNever = ["Track you outside ysocial", "Sell it or show you ads", "Keep it forever"];
