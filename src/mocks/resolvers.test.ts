import { execute, parse, type ExecutionResult } from 'graphql';
import { describe, expect, it } from 'vitest';
import { MockServer } from './server';

/** Backend authorisation is tested directly: the client is never trusted. */
async function run(server: MockServer, query: string, variables: Record<string, unknown> = {}) {
  return (await execute({ schema: server.schema, document: parse(query), variableValues: variables, contextValue: server })) as ExecutionResult<
    Record<string, unknown>
  >;
}

const PUBLISH = `mutation($k: ID!) { publishContent(workspaceId: "ws_northwind", id: "nw-107", idempotencyKey: $k) { status version } }`;
const code = (r: ExecutionResult) => r.errors?.[0]?.extensions?.code;

describe('mock backend authorisation & invariants', () => {
  it('rejects publishing for non-owners', async () => {
    const server = new MockServer();
    server.setRole('ws_northwind', 'EDITOR');
    expect(code(await run(server, PUBLISH, { k: 'a' }))).toBe('FORBIDDEN');
  });

  it('rejects metadata edits for viewers', async () => {
    const server = new MockServer();
    server.setRole('ws_northwind', 'VIEWER');
    const result = await run(
      server,
      `mutation { updateContentMetadata(input: { workspaceId: "ws_northwind", id: "nw-107", expectedVersion: 1, title: "x", description: "", visibility: PUBLIC, tags: [] }) { id } }`,
    );
    expect(code(result)).toBe('FORBIDDEN');
  });

  it('does not expose content through another workspace', async () => {
    const server = new MockServer();
    const result = await run(server, `{ content(workspaceId: "ws_lumen", id: "nw-107") { id } }`);
    expect(code(result)).toBe('NOT_FOUND');
  });

  it('applies a publish once per idempotency key', async () => {
    const server = new MockServer();
    await run(server, PUBLISH, { k: 'same' });
    const replay = await run(server, PUBLISH, { k: 'same' });
    expect(replay.errors).toBeUndefined();
    expect(server.commits.publishContent).toBe(1);
  });

  it('rejects stale metadata writes (optimistic concurrency)', async () => {
    const server = new MockServer();
    await run(server, PUBLISH, { k: 'bump' }); // version 1 → 2
    const result = await run(
      server,
      `mutation { updateContentMetadata(input: { workspaceId: "ws_northwind", id: "nw-107", expectedVersion: 1, title: "x", description: "", visibility: PUBLIC, tags: [] }) { id } }`,
    );
    expect(code(result)).toBe('CONFLICT');
  });

  it('returns partial data when the media service is degraded', async () => {
    const server = new MockServer({ settings: { degradedThumbnails: true } });
    const result = await run(server, `{ workspaceContent(workspaceId: "ws_northwind") { items { id thumbnailUrl } } }`);
    const items = (result.data?.workspaceContent as { items: Array<{ thumbnailUrl: string | null }> }).items;
    expect(items).toHaveLength(9);
    expect(items.filter((i) => i.thumbnailUrl === null).length).toBeGreaterThan(0);
    expect(result.errors?.every((e) => e.extensions?.code === 'UPSTREAM_UNAVAILABLE')).toBe(true);
  });
});
