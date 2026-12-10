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
    workspaceContent(
      workspaceId: ID!
      filter: ContentFilter
    ): ContentConnection!
    content(workspaceId: ID!, id: ID!): ContentItem
  }

  type Mutation {
    updateContentMetadata(input: UpdateContentMetadataInput!): ContentItem!
    publishContent(workspaceId: ID!, id: ID!, idempotencyKey: ID!): ContentItem!
    unpublishContent(
      workspaceId: ID!
      id: ID!
      idempotencyKey: ID!
    ): ContentItem!
  }
`;
