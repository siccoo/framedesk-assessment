/**
 * The GraphQL contract shared by the mock backend and the client.
 *
 * Design notes:
 * - Workspace-scoped queries/mutations always take an explicit `workspaceId`. The server
 *   scopes every lookup to it, so an ID from another workspace resolves as NOT_FOUND.
 * - Capabilities (canPublish, …) are computed by the server from the role. The client
 *   renders from capabilities, never from the role name, so the permission matrix lives
 *   in exactly one place (the backend).
 * - `thumbnailUrl` is nullable because it is served by a separate media service that can
 *   be degraded; this is what produces partial responses (data + errors).
 * - Domain failures are GraphQL errors with a stable `extensions.code`
 *   (FORBIDDEN, CONTENT_NOT_READY, CONFLICT, NOT_FOUND, BAD_USER_INPUT, INVALID_STATE).
 * - Status mutations take an `idempotencyKey` so retries after an uncertain outcome are safe.
 */
export const typeDefs = /* GraphQL */ `
  enum Role {
    OWNER
    EDITOR
    VIEWER
  }

  enum ContentType {
    VIDEO
    ARTICLE
    PODCAST
    GALLERY
  }

  enum PublicationStatus {
    DRAFT
    PUBLISHED
    UNPUBLISHED
  }

  enum Visibility {
    PUBLIC
    UNLISTED
    PRIVATE
  }

  enum ProcessingState {
    PROCESSING
    READY
    FAILED
  }

  type Workspace {
    id: ID!
    name: String!
    plan: String!
  }

  type WorkspacePermissions {
    workspaceId: ID!
    role: Role!
    canViewContent: Boolean!
    canEditMetadata: Boolean!
    canPublish: Boolean!
    canUnpublish: Boolean!
  }

  type ProcessingInfo {
    state: ProcessingState!
    "0-100 while PROCESSING, otherwise null"
    progress: Int
    message: String
  }

  type ContentItem {
    id: ID!
    workspaceId: ID!
    title: String!
    description: String!
    type: ContentType!
    status: PublicationStatus!
    visibility: Visibility!
    "Resolved by the media service. Null (with an error) when that service is degraded."
    thumbnailUrl: String
    processing: ProcessingInfo!
    durationSeconds: Int
    tags: [String!]!
    updatedAt: String!
    updatedBy: String!
    publishedAt: String
    "Incremented on every write; used for optimistic concurrency on metadata edits."
    version: Int!
  }

  type ContentConnection {
    workspaceId: ID!
    totalCount: Int!
    items: [ContentItem!]!
  }

  input ContentFilter {
    search: String
    type: ContentType
    status: PublicationStatus
    visibility: Visibility
  }

  input UpdateContentMetadataInput {
    workspaceId: ID!
    id: ID!
    expectedVersion: Int!
    title: String!
    description: String!
    visibility: Visibility!
    tags: [String!]!
  }

  type Query {
    workspaces: [Workspace!]!
    workspacePermissions(workspaceId: ID!): WorkspacePermissions!
    workspaceContent(workspaceId: ID!, filter: ContentFilter): ContentConnection!
    content(workspaceId: ID!, id: ID!): ContentItem
  }

  type Mutation {
    updateContentMetadata(input: UpdateContentMetadataInput!): ContentItem!
    publishContent(workspaceId: ID!, id: ID!, idempotencyKey: ID!): ContentItem!
    unpublishContent(workspaceId: ID!, id: ID!, idempotencyKey: ID!): ContentItem!
  }
`;
