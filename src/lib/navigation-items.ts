import { z } from "zod/mini";

export const navigationItemSchema = z.enum([
  "feed",
  "following",
  "search",
  "messages",
  "activity",
  "communities",
  "profile",
  "saved",
]);

export type NavigationItem = z.infer<typeof navigationItemSchema>;
