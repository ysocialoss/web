import { z } from "zod/mini";
import { ApiError } from "@ysocialoss/shared";
import { errorMessage, sendRequest, userSchema } from "@/lib/api";

export const stageKinds = ["info", "submission", "review", "voting", "results"] as const;
export type StageKind = (typeof stageKinds)[number];
export const phases = ["upcoming", "live", "judging", "ended"] as const;
export type Phase = (typeof phases)[number];

const imageSchema = z.object({
  id: z.string(),
  width: z.number(),
  height: z.number(),
  blurhash: z.nullable(z.string()),
});
export type EventImage = z.infer<typeof imageSchema>;

const stageSchema = z.object({
  id: z.string(),
  kind: z.enum(stageKinds),
  title: z.string(),
  blurb: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
});
export type EventStage = z.infer<typeof stageSchema>;

const fieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(["text", "longtext", "url", "image", "select", "checkbox"]),
  required: z.boolean(),
  help: z.optional(z.string()),
  maxLength: z.optional(z.number()),
  choices: z.optional(z.array(z.string())),
});
export type EventField = z.infer<typeof fieldSchema>;

const entryData = z.record(z.string(), z.union([z.string(), z.boolean()]));
export type EntryData = z.infer<typeof entryData>;

const listSchema = z.object({
  now: z.string(),
  events: z.array(z.object({
    slug: z.string(),
    title: z.string(),
    tagline: z.string(),
    cover: z.nullable(imageSchema),
    coverSquare: z.nullable(imageSchema),
    phase: z.enum(phases),
    stage: z.nullable(z.object({
      kind: z.enum(stageKinds),
      title: z.string(),
      endsAt: z.nullable(z.string()),
    })),
    startsAt: z.nullable(z.string()),
    endsAt: z.nullable(z.string()),
  })),
});
export type EventSummary = z.infer<typeof listSchema>["events"][number];

export const submissionStatuses = ["pending", "approved", "rejected", "withdrawn"] as const;
export type SubmissionStatus = (typeof submissionStatuses)[number];

const ownSubmissionSchema = z.object({
  id: z.string(),
  status: z.enum(submissionStatuses),
  data: entryData,
  feedback: z.nullable(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
  images: z.array(imageSchema),
});
export type OwnSubmission = z.infer<typeof ownSubmissionSchema>;

const detailSchema = z.object({
  now: z.string(),
  event: z.object({
    id: z.string(),
    slug: z.string(),
    title: z.string(),
    tagline: z.string(),
    description: z.string(),
    rules: z.string(),
    reward: z.string(),
    visibility: z.enum(["published", "archived"]),
    settings: z.object({
      maxSubmissionsPerUser: z.number(),
      votesPerUser: z.nullable(z.number()),
      showLiveCounts: z.boolean(),
      anonymize: z.boolean(),
      requireReview: z.boolean(),
      minAccountAgeDays: z.number(),
    }),
    fields: z.array(fieldSchema),
    cover: z.nullable(imageSchema),
    coverSquare: z.nullable(imageSchema),
    resultsPublished: z.boolean(),
  }),
  stages: z.array(stageSchema),
  currentStageId: z.nullable(z.string()),
  nextStageId: z.nullable(z.string()),
  overridden: z.boolean(),
  phase: z.enum(phases),
  galleryOpen: z.boolean(),
  viewer: z.object({
    signedIn: z.boolean(),
    submissions: z.array(ownSubmissionSchema),
    votesUsed: z.number(),
    votesRemaining: z.nullable(z.number()),
  }),
});
export type EventDetail = z.infer<typeof detailSchema>;

const galleryItemSchema = z.object({
  id: z.string(),
  data: entryData,
  images: z.array(imageSchema),
  author: z.nullable(userSchema),
  votes: z.nullable(z.number()),
  voted: z.boolean(),
  own: z.boolean(),
});
export type GalleryItem = z.infer<typeof galleryItemSchema>;

const galleryPageSchema = z.object({
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  submissions: z.array(galleryItemSchema),
});

const resultsSchema = z.object({
  publishedAt: z.string(),
  results: z.array(z.extend(galleryItemSchema, { place: z.number(), note: z.nullable(z.string()) })),
});
export type EventResult = z.infer<typeof resultsSchema>["results"][number];

const voteSummarySchema = z.object({ votesUsed: z.number(), votesRemaining: z.nullable(z.number()) });
export type VoteSummary = z.infer<typeof voteSummarySchema>;

const base = (slug: string) => `/api/events/${encodeURIComponent(slug)}`;

export const eventAssetUrl = (slug: string, id: string) => `${base(slug)}/assets/${id}`;
export const eventImageUrl = (slug: string, id: string) => `${base(slug)}/images/${id}`;

export const eventsApi = {
  list: (signal: AbortSignal) => sendRequest("/api/events", listSchema, "GET", undefined, signal),
  detail: (slug: string, signal: AbortSignal) => sendRequest(base(slug), detailSchema, "GET", undefined, signal),
  gallery: (slug: string, page: number, signal: AbortSignal) =>
    sendRequest(`${base(slug)}/submissions?page=${page}`, galleryPageSchema, "GET", undefined, signal),
  results: (slug: string, signal: AbortSignal) =>
    sendRequest(`${base(slug)}/results`, resultsSchema, "GET", undefined, signal),
  submit: (slug: string, data: EntryData) =>
    sendRequest(`${base(slug)}/my-submissions`, ownSubmissionSchema, "POST", { data }, AbortSignal.timeout(20_000)),
  update: (slug: string, id: string, data: EntryData) =>
    sendRequest(`${base(slug)}/my-submissions/${id}`, ownSubmissionSchema, "PUT", { data }, AbortSignal.timeout(20_000)),
  withdraw: (slug: string, id: string) =>
    sendRequest(`${base(slug)}/my-submissions/${id}`, z.undefined(), "DELETE", undefined, AbortSignal.timeout(10_000)),
  uploadImage: (slug: string, file: File, signal: AbortSignal) =>
    sendRequest(`${base(slug)}/submission-images`, imageSchema, "POST",
      file.slice(0, file.size, "application/octet-stream"), signal, {
        "X-Post-Image-Name": encodeURIComponent(Array.from(file.name).slice(0, 255).join("")),
      }),
  discardImage: (slug: string, id: string) =>
    sendRequest(`${base(slug)}/submission-images/${id}`, z.undefined(), "DELETE", undefined, AbortSignal.timeout(10_000)),
  vote: (slug: string, submissionId: string) =>
    sendRequest(`${base(slug)}/votes/${submissionId}`, voteSummarySchema, "PUT", undefined, AbortSignal.timeout(10_000)),
  unvote: (slug: string, submissionId: string) =>
    sendRequest(`${base(slug)}/votes/${submissionId}`, voteSummarySchema, "DELETE", undefined, AbortSignal.timeout(10_000)),
};

const messages = new Map([
  ["event_not_found", "This event does not exist."],
  ["event_closed", "This event is archived and no longer accepts changes."],
  ["gallery_not_open", "Entries are not public yet."],
  ["submissions_closed", "Submissions are not open right now."],
  ["voting_closed", "Voting is not open right now."],
  ["submission_limit_reached", "You have reached the entry limit for this event."],
  ["submission_locked", "Entries can no longer be withdrawn."],
  ["submission_not_found", "This entry no longer exists."],
  ["submission_withdrawn", "This entry was withdrawn and cannot be edited."],
  ["invalid_event_submission", "Check the highlighted answers and try again."],
  ["invalid_event_image", "One of the images is no longer available. Add it again."],
  ["event_image_limit", "You have too many unsent images. Remove some and try again."],
  ["own_submission", "You cannot vote for your own entry."],
  ["vote_limit_reached", "You have used all your votes. Take one back to vote again."],
  ["account_too_new", "Your account is too new to take part in this event yet."],
  ["results_not_published", "Results are not published yet."],
  ["invalid_post_image", "Choose a JPEG, PNG or WebP image."],
  ["post_image_rejected", "This image did not pass the safety check."],
]);

export function eventErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const message = messages.get(error.message);
    if (message) return message;
  }
  return errorMessage(error);
}
