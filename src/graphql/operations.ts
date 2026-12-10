import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ContentConnection,
  ContentDetail,
  ContentFilter,
  UpdateContentMetadataInput,
  Workspace,
  WorkspacePermissions,
} from './types';

/* ---------------------------------------------------------------- fragments */

// workspaceId is part of ContentItem's cache key, so every selection must include it.
export const CONTENT_SUMMARY_FIELDS = gql`
  fragment ContentSummaryFields on ContentItem {
    id
    workspaceId
    title
    type
    status
    visibility
    thumbnailUrl
    updatedAt
    version
    processing {
      state
      progress
      message
    }
  }
`;

export const CONTENT_DETAIL_FIELDS = gql`
  fragment ContentDetailFields on ContentItem {
    ...ContentSummaryFields
    description
    tags
    durationSeconds
    publishedAt
    updatedBy
  }
  ${CONTENT_SUMMARY_FIELDS}
`;

/* ------------------------------------------------------------------ queries */

export const WORKSPACES_QUERY: TypedDocumentNode<{ workspaces: Workspace[] }, Record<string, never>> = gql`
  query Workspaces {
    workspaces {
      id
      name
      plan
    }
  }
`;

export interface PermissionsData {
  workspacePermissions: WorkspacePermissions;
}
export const PERMISSIONS_QUERY: TypedDocumentNode<PermissionsData, { workspaceId: string }> = gql`
  query WorkspacePermissions($workspaceId: ID!) {
    workspacePermissions(workspaceId: $workspaceId) {
      workspaceId
      role
      canViewContent
      canEditMetadata
      canPublish
      canUnpublish
    }
  }
`;

export interface WorkspaceContentData {
  workspaceContent: ContentConnection;
}
export interface WorkspaceContentVars {
  workspaceId: string;
  filter: ContentFilter;
}
export const WORKSPACE_CONTENT_QUERY: TypedDocumentNode<WorkspaceContentData, WorkspaceContentVars> = gql`
  query WorkspaceContent($workspaceId: ID!, $filter: ContentFilter) {
    workspaceContent(workspaceId: $workspaceId, filter: $filter) {
      workspaceId
      totalCount
      items {
        ...ContentSummaryFields
      }
    }
  }
  ${CONTENT_SUMMARY_FIELDS}
`;

export interface ContentDetailData {
  content: ContentDetail | null;
}
export interface ContentRef {
  workspaceId: string;
  id: string;
}
export const CONTENT_DETAIL_QUERY: TypedDocumentNode<ContentDetailData, ContentRef> = gql`
  query ContentDetail($workspaceId: ID!, $id: ID!) {
    content(workspaceId: $workspaceId, id: $id) {
      ...ContentDetailFields
    }
  }
  ${CONTENT_DETAIL_FIELDS}
`;

/* ---------------------------------------------------------------- mutations */

export const UPDATE_CONTENT_METADATA: TypedDocumentNode<
  { updateContentMetadata: ContentDetail },
  { input: UpdateContentMetadataInput }
> = gql`
  mutation UpdateContentMetadata($input: UpdateContentMetadataInput!) {
    updateContentMetadata(input: $input) {
      ...ContentDetailFields
    }
  }
  ${CONTENT_DETAIL_FIELDS}
`;

export interface StatusMutationVars extends ContentRef {
  idempotencyKey: string;
}

export const PUBLISH_CONTENT: TypedDocumentNode<{ publishContent: ContentDetail }, StatusMutationVars> = gql`
  mutation PublishContent($workspaceId: ID!, $id: ID!, $idempotencyKey: ID!) {
    publishContent(workspaceId: $workspaceId, id: $id, idempotencyKey: $idempotencyKey) {
      ...ContentDetailFields
    }
  }
  ${CONTENT_DETAIL_FIELDS}
`;

export const UNPUBLISH_CONTENT: TypedDocumentNode<{ unpublishContent: ContentDetail }, StatusMutationVars> = gql`
  mutation UnpublishContent($workspaceId: ID!, $id: ID!, $idempotencyKey: ID!) {
    unpublishContent(workspaceId: $workspaceId, id: $id, idempotencyKey: $idempotencyKey) {
      ...ContentDetailFields
    }
  }
  ${CONTENT_DETAIL_FIELDS}
`;
