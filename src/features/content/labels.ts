import type { IconName } from "../../components/Icon";
import type { Tone } from "../../components/Badge";
import type {
  ContentType,
  ProcessingState,
  PublicationStatus,
  Role,
  Visibility,
} from "../../graphql/types";

export const TYPE_META: Record<ContentType, { label: string; icon: IconName }> =
  {
    VIDEO: { label: "Video", icon: "video" },
    ARTICLE: { label: "Article", icon: "article" },
    PODCAST: { label: "Podcast", icon: "podcast" },
    GALLERY: { label: "Gallery", icon: "gallery" },
  };

export const STATUS_META: Record<
  PublicationStatus,
  { label: string; tone: Tone }
> = {
  PUBLISHED: { label: "Published", tone: "green" },
  DRAFT: { label: "Draft", tone: "neutral" },
  UNPUBLISHED: { label: "Unpublished", tone: "amber" },
};

export const VISIBILITY_META: Record<
  Visibility,
  { label: string; icon: IconName; hint: string }
> = {
  PUBLIC: {
    label: "Public",
    icon: "globe",
    hint: "Anyone can find and view it",
  },
  UNLISTED: {
    label: "Unlisted",
    icon: "link",
    hint: "Only people with the link",
  },
  PRIVATE: { label: "Private", icon: "lock", hint: "Only workspace members" },
};

export const PROCESSING_META: Record<
  ProcessingState,
  { label: string; tone: Tone }
> = {
  READY: { label: "Ready", tone: "green" },
  PROCESSING: { label: "Processing", tone: "blue" },
  FAILED: { label: "Failed", tone: "red" },
};

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  EDITOR: "Editor",
  VIEWER: "Viewer",
};

export const CONTENT_TYPES = Object.keys(TYPE_META) as ContentType[];
export const STATUSES = Object.keys(STATUS_META) as PublicationStatus[];
export const VISIBILITIES = Object.keys(VISIBILITY_META) as Visibility[];
