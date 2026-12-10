/**
 * TypeScript mirrors of the GraphQL schema (src/graphql/schema.ts).
 * Hand-written to keep the toolchain small; in a real project these would be generated
 * with GraphQL Code Generator from the same SDL.
 */

export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';
export type ContentType = 'VIDEO' | 'ARTICLE' | 'PODCAST' | 'GALLERY';
export type PublicationStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
export type Visibility = 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
export type ProcessingState = 'PROCESSING' | 'READY' | 'FAILED';

export interface Workspace {
  __typename?: 'Workspace';
  id: string;
  name: string;
  plan: string;
}

export interface Capabilities {
  canViewContent: boolean;
  canEditMetadata: boolean;
  canPublish: boolean;
  canUnpublish: boolean;
}

export interface WorkspacePermissions extends Capabilities {
  __typename?: 'WorkspacePermissions';
  workspaceId: string;
  role: Role;
}

export interface ProcessingInfo {
  __typename?: 'ProcessingInfo';
  state: ProcessingState;
  progress: number | null;
  message: string | null;
}

/** Fields selected by list views (ContentSummaryFields fragment). */
export interface ContentSummary {
  __typename?: 'ContentItem';
  id: string;
  workspaceId: string;
  title: string;
  type: ContentType;
  status: PublicationStatus;
  visibility: Visibility;
  thumbnailUrl: string | null;
  updatedAt: string;
  version: number;
  processing: ProcessingInfo;
}

/** Fields selected by the detail view (ContentDetailFields fragment). */
export interface ContentDetail extends ContentSummary {
  description: string;
  tags: string[];
  durationSeconds: number | null;
  publishedAt: string | null;
  updatedBy: string;
}

export interface ContentConnection {
  __typename?: 'ContentConnection';
  workspaceId: string;
  totalCount: number;
  items: ContentSummary[];
}

export interface ContentFilter {
  search?: string | null;
  type?: ContentType | null;
  status?: PublicationStatus | null;
  visibility?: Visibility | null;
}

export interface UpdateContentMetadataInput {
  workspaceId: string;
  id: string;
  expectedVersion: number;
  title: string;
  description: string;
  visibility: Visibility;
  tags: string[];
}

/** Stable error codes returned in `extensions.code`. */
export type DomainErrorCode =
  | 'FORBIDDEN'
  | 'CONTENT_NOT_READY'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'BAD_USER_INPUT'
  | 'INVALID_STATE'
  | 'UPSTREAM_UNAVAILABLE';
