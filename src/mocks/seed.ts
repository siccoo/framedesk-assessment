import type {
  ContentType,
  ProcessingState,
  PublicationStatus,
  Role,
  Visibility,
  Workspace,
} from '../graphql/types';

/** Server-side record shapes (no __typename; the GraphQL layer adds it). */
export interface ContentRecord {
  id: string;
  workspaceId: string;
  title: string;
  description: string;
  type: ContentType;
  status: PublicationStatus;
  visibility: Visibility;
  processing: { state: ProcessingState; progress: number | null; message: string | null };
  durationSeconds: number | null;
  tags: string[];
  updatedAt: string;
  updatedBy: string;
  publishedAt: string | null;
  version: number;
}

export type WorkspaceRecord = Omit<Workspace, '__typename'>;

export const WORKSPACE_IDS = {
  northwind: 'ws_northwind',
  lumen: 'ws_lumen',
} as const;

/** Well-known content IDs used by the guided scenarios and tests. */
export const SCENARIO_CONTENT = {
  /** Ready, draft video — target for publish / permission / timeout scenarios. */
  publishable: 'nw-107',
  /** Video still processing — Scenario D. */
  processing: 'nw-104',
} as const;

const READY = { state: 'READY', progress: null, message: null } as const;

type SeedRow = [
  id: string,
  title: string,
  type: ContentType,
  status: PublicationStatus,
  visibility: Visibility,
  updatedAt: string,
  extra?: Partial<ContentRecord>,
];

function row(workspaceId: string, [id, title, type, status, visibility, updatedAt, extra]: SeedRow): ContentRecord {
  return {
    id,
    workspaceId,
    title,
    description: '',
    type,
    status,
    visibility,
    processing: { ...READY },
    durationSeconds: type === 'VIDEO' ? 600 : type === 'PODCAST' ? 2400 : null,
    tags: [],
    updatedAt,
    updatedBy: 'Alex Morgan',
    publishedAt: status === 'PUBLISHED' ? updatedAt : null,
    version: 1,
    ...extra,
  };
}

/** Deterministic seed data. Every call returns fresh, unshared objects. */
export function createSeed(): {
  workspaces: WorkspaceRecord[];
  content: ContentRecord[];
  roles: Record<string, Role>;
} {
  const nw = WORKSPACE_IDS.northwind;
  const lm = WORKSPACE_IDS.lumen;

  const northwind: SeedRow[] = [
    ['nw-101', 'Election Night Live: Results Desk', 'VIDEO', 'PUBLISHED', 'PUBLIC', '2026-12-09T21:40:00Z', {
      description: 'Rolling coverage from the results desk with live constituency calls and analysis.',
      tags: ['politics', 'live'], durationSeconds: 7260, updatedBy: 'Priya Natarajan',
    }],
    ['nw-102', 'Inside the Port Expansion Deal', 'ARTICLE', 'DRAFT', 'PRIVATE', '2026-12-09T16:05:00Z', {
      description: 'An investigation into the financing behind the harbour expansion.',
      tags: ['investigation', 'infrastructure'], updatedBy: 'Tomás Reyes',
    }],
    ['nw-103', 'Morning Briefing — Episode 214', 'PODCAST', 'PUBLISHED', 'PUBLIC', '2026-12-09T06:00:00Z', {
      description: 'The five stories you need to know before 9am.', tags: ['daily'], durationSeconds: 1380,
    }],
    [SCENARIO_CONTENT.processing, 'Flood Recovery: One Year On', 'VIDEO', 'DRAFT', 'UNLISTED', '2026-12-08T14:32:00Z', {
      description: 'A documentary short revisiting the communities rebuilding after last winter’s floods.',
      tags: ['documentary', 'climate'], durationSeconds: 1460,
      processing: { state: 'PROCESSING', progress: 62, message: 'Transcoding 4K master' },
    }],
    ['nw-105', 'City Council Budget, Explained', 'ARTICLE', 'UNPUBLISHED', 'PUBLIC', '2026-12-07T11:20:00Z', {
      description: 'Where the money goes, line by line.', tags: ['explainer', 'local'], updatedBy: 'Priya Natarajan',
    }],
    ['nw-106', 'Photo Essay: Harbour at Dawn', 'GALLERY', 'PUBLISHED', 'PUBLIC', '2026-12-06T08:45:00Z', {
      description: 'Twenty-four frames from the working harbour before sunrise.', tags: ['photography'],
    }],
    [SCENARIO_CONTENT.publishable, 'Interview: The New Transit Chief', 'VIDEO', 'DRAFT', 'PRIVATE', '2026-12-05T17:10:00Z', {
      description: 'A sit-down interview on fares, reliability and the night bus network.',
      tags: ['interview', 'transport'], durationSeconds: 1825, updatedBy: 'Tomás Reyes',
    }],
    ['nw-108', 'Weekend Sport Highlights', 'VIDEO', 'DRAFT', 'PUBLIC', '2026-12-04T22:15:00Z', {
      description: 'All the goals and key moments from the weekend fixtures.', tags: ['sport'], durationSeconds: 540,
      processing: { state: 'FAILED', progress: null, message: 'Transcode failed: unsupported audio codec' },
    }],
    ['nw-109', 'Data Desk: Housing Prices Q3', 'ARTICLE', 'PUBLISHED', 'UNLISTED', '2026-12-02T10:00:00Z', {
      description: 'Interactive charts tracking regional house prices.', tags: ['data', 'housing'],
    }],
  ];

  const lumen: SeedRow[] = [
    ['lm-201', 'Brand Film — Atlas Outdoor', 'VIDEO', 'PUBLISHED', 'PUBLIC', '2026-12-09T13:00:00Z', {
      description: 'Ninety-second hero film for the winter campaign.', tags: ['client', 'campaign'], durationSeconds: 92,
    }],
    ['lm-202', 'Behind the Lens: Episode 4', 'VIDEO', 'DRAFT', 'PRIVATE', '2026-12-09T09:30:00Z', {
      description: 'The crew on lighting a night exterior with one generator.', tags: ['series', 'bts'], durationSeconds: 980,
      processing: { state: 'PROCESSING', progress: 18, message: 'Generating captions' }, updatedBy: 'Jun Park',
    }],
    ['lm-203', 'Lookbook: Spring ’27', 'GALLERY', 'DRAFT', 'UNLISTED', '2026-12-08T15:45:00Z', {
      description: 'Selects from the two-day studio shoot.', tags: ['fashion'], updatedBy: 'Jun Park',
    }],
    ['lm-204', 'Creator Roundtable (Audio)', 'PODCAST', 'PUBLISHED', 'PUBLIC', '2026-12-07T19:00:00Z', {
      description: 'Four creators on pricing, burnout and long-form video.', tags: ['community'], durationSeconds: 3120,
    }],
    ['lm-205', 'Case Study: Meridian Hotels', 'ARTICLE', 'UNPUBLISHED', 'PRIVATE', '2026-12-05T12:10:00Z', {
      description: 'How a 6-week content sprint lifted direct bookings.', tags: ['case-study'],
    }],
    ['lm-206', 'Product Teaser — 15s Cut', 'VIDEO', 'DRAFT', 'PUBLIC', '2026-12-04T16:20:00Z', {
      description: 'Vertical cut-down for paid social.', tags: ['social'], durationSeconds: 15, updatedBy: 'Jun Park',
    }],
    ['lm-207', 'Festival Recap Reel', 'VIDEO', 'PUBLISHED', 'PUBLIC', '2026-12-01T10:30:00Z', {
      description: 'Three days, four stages, one reel.', tags: ['events'], durationSeconds: 210,
    }],
    ['lm-208', 'Studio Culture Q&A', 'ARTICLE', 'DRAFT', 'PRIVATE', '2026-11-28T09:00:00Z', {
      description: 'Answers to the questions candidates ask us most.', tags: ['hiring'],
    }],
  ];

  return {
    workspaces: [
      { id: nw, name: 'Northwind News', plan: 'Enterprise' },
      { id: lm, name: 'Lumen Studios', plan: 'Team' },
    ],
    content: [...northwind.map((r) => row(nw, r)), ...lumen.map((r) => row(lm, r))],
    roles: { [nw]: 'OWNER', [lm]: 'EDITOR' },
  };
}
