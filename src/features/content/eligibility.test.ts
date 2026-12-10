import { describe, expect, it } from "vitest";
import type { ProcessingInfo, PublicationStatus } from "../../graphql/types";
import { getStatusActionEligibility } from "./eligibility";

const ready: ProcessingInfo = { state: "READY", progress: null, message: null };
const owner = { canPublish: true, canUnpublish: true };
const editor = { canPublish: false, canUnpublish: false };
const item = (
  status: PublicationStatus,
  processing: ProcessingInfo = ready,
) => ({ status, processing });

describe("getStatusActionEligibility", () => {
  it.each([
    [
      "owner, ready draft",
      item("DRAFT"),
      owner,
      { allowed: true, action: "PUBLISH" },
    ],
    [
      "owner, published",
      item("PUBLISHED"),
      owner,
      { allowed: true, action: "UNPUBLISH" },
    ],
    [
      "editor, ready draft",
      item("DRAFT"),
      editor,
      { allowed: false, code: "NO_PERMISSION" },
    ],
    [
      "editor, published",
      item("PUBLISHED"),
      editor,
      { allowed: false, code: "NO_PERMISSION", action: "UNPUBLISH" },
    ],
    [
      "owner, processing",
      item("DRAFT", { state: "PROCESSING", progress: 40, message: null }),
      owner,
      { allowed: false, code: "PROCESSING" },
    ],
    [
      "owner, failed processing",
      item("UNPUBLISHED", { state: "FAILED", progress: null, message: null }),
      owner,
      { allowed: false, code: "PROCESSING_FAILED" },
    ],
  ] as const)("%s", (_, input, caps, expected) => {
    expect(getStatusActionEligibility(input, caps)).toMatchObject(expected);
  });

  it("reports permission before processing state", () => {
    const result = getStatusActionEligibility(
      item("DRAFT", { state: "PROCESSING", progress: 10, message: null }),
      editor,
    );
    expect(result).toMatchObject({ allowed: false, code: "NO_PERMISSION" });
  });
});
