import type { Capabilities, ContentSummary } from "../../graphql/types";

export type StatusAction = "PUBLISH" | "UNPUBLISH";

export type Eligibility =
  | { allowed: true; action: StatusAction }
  | {
      allowed: false;
      action: StatusAction;
      code: "NO_PERMISSION" | "PROCESSING" | "PROCESSING_FAILED";
      reason: string;
    };

/** Which status action applies to an item in its current state. */
export function statusActionFor(
  item: Pick<ContentSummary, "status">,
): StatusAction {
  return item.status === "PUBLISHED" ? "UNPUBLISH" : "PUBLISH";
}

/**
 * Pure UX rule: can the user attempt the status action, and if not, why?
 * Mirrors the server rules so we can explain them up-front; the server remains the authority.
 */
export function getStatusActionEligibility(
  item: Pick<ContentSummary, "status" | "processing">,
  capabilities: Pick<Capabilities, "canPublish" | "canUnpublish">,
): Eligibility {
  const action = statusActionFor(item);

  if (action === "UNPUBLISH") {
    return capabilities.canUnpublish
      ? { allowed: true, action }
      : {
          allowed: false,
          action,
          code: "NO_PERMISSION",
          reason: "Only workspace owners can unpublish content.",
        };
  }

  if (!capabilities.canPublish) {
    return {
      allowed: false,
      action,
      code: "NO_PERMISSION",
      reason: "Only workspace owners can publish content.",
    };
  }
  if (item.processing.state === "PROCESSING") {
    const progress =
      item.processing.progress != null ? ` (${item.processing.progress}%)` : "";
    return {
      allowed: false,
      action,
      code: "PROCESSING",
      reason: `This media is still processing${progress}. You can publish it once processing completes.`,
    };
  }
  if (item.processing.state === "FAILED") {
    return {
      allowed: false,
      action,
      code: "PROCESSING_FAILED",
      reason:
        "Processing failed, so this item can’t be published. Re-upload the source file to try again.",
    };
  }
  return { allowed: true, action };
}
