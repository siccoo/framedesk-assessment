import { useQuery } from '@apollo/client';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Banner } from '../../../components/Banner';
import { Icon } from '../../../components/Icon';
import { ErrorState, StateView } from '../../../components/StateView';
import { CONTENT_DETAIL_QUERY } from '../../../graphql/operations';
import type { ContentDetail } from '../../../graphql/types';
import { classifyError, hasErrorCode } from '../../../lib/errors';
import { formatDateTime, formatDuration } from '../../../lib/format';
import { usePermissions, type PermissionsState } from '../../permissions/usePermissions';
import { useCurrentWorkspace } from '../../workspaces/WorkspaceContext';
import { ProcessingIndicator, StatusBadge, TypeLabel, VisibilityLabel } from '../components/ContentBadges';
import { Thumbnail } from '../components/Thumbnail';
import { ROLE_LABEL } from '../labels';
import { usePendingStatusChange } from '../publishing/pendingActions';
import { MetadataSection } from './MetadataSection';
import { PublishPanel } from './PublishPanel';
import styles from './ContentDetail.module.css';

/** While media is processing, poll so the page updates when it becomes publishable. */
export const PROCESSING_POLL_MS = 2000;

export function ContentDetailPage() {
  const workspace = useCurrentWorkspace();
  const { contentId = '' } = useParams();
  const location = useLocation();
  const permissions = usePermissions(workspace.id);

  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(CONTENT_DETAIL_QUERY, {
    variables: { workspaceId: workspace.id, id: contentId },
    fetchPolicy: 'cache-and-network',
  });
  const item = data?.content && data.content.workspaceId === workspace.id ? data.content : null;

  const processingState = item?.processing.state;
  useEffect(() => {
    if (processingState !== 'PROCESSING') return;
    startPolling(PROCESSING_POLL_MS);
    return () => stopPolling();
  }, [processingState, startPolling, stopPolling]);

  const fromSearch = (location.state as { fromSearch?: string } | null)?.fromSearch ?? '';
  const backLink = (
    <Link to={`/w/${workspace.id}${fromSearch}`} className={styles.back}>
      <Icon name="chevronLeft" size={16} /> Content library
    </Link>
  );

  if (!item) {
    const notFound = hasErrorCode(error, 'NOT_FOUND') || (!loading && !error && data && !data.content);
    return (
      <div className={styles.page}>
        {backLink}
        {notFound ? (
          <StateView icon="search" title="Content not found" description="This item doesn’t exist in this workspace, or it was removed." />
        ) : error && !loading ? (
          <ErrorState title="Couldn’t load this item" message={classifyError(error).message} onRetry={() => void refetch().catch(() => undefined)} />
        ) : (
          <DetailSkeleton />
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {backLink}
      <DetailHeader item={item} />

      {error?.networkError && (
        <Banner tone="warning" title="Showing saved details">We couldn’t refresh this item. What you see may be out of date.</Banner>
      )}

      <div className={styles.layout}>
        <div className={styles.main}>
          <Thumbnail
            url={item.thumbnailUrl}
            type={item.type}
            size="lg"
            durationSeconds={item.durationSeconds}
            processing={item.processing.state === 'PROCESSING'}
          />
          {item.processing.state !== 'READY' && (
            <Banner tone={item.processing.state === 'FAILED' ? 'error' : 'info'} live={false} title={item.processing.state === 'FAILED' ? 'Processing failed' : 'Media is processing'}>
              <ProcessingIndicator processing={item.processing} />
            </Banner>
          )}
          <MetadataSection item={item} canEdit={permissions.canEditMetadata} />
        </div>

        <aside className={styles.side} aria-label="Item actions and information">
          <PublishPanel item={item} permissions={permissions} />
          <InfoCard item={item} />
          <AccessCard permissions={permissions} />
        </aside>
      </div>
    </div>
  );
}

function DetailHeader({ item }: { item: ContentDetail }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pending = usePendingStatusChange(item.workspaceId, item.id);

  // Move focus to the page heading on navigation so screen-reader users land in context.
  useEffect(() => {
    headingRef.current?.focus();
  }, [item.id]);

  useEffect(() => {
    document.title = `${item.title} · FrameDesk`;
    return () => {
      document.title = 'FrameDesk';
    };
  }, [item.title]);

  return (
    <header className={styles.header}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>{item.title}</h1>
      <div className={styles.meta}>
        <StatusBadge status={item.status} pending={pending} />
        <TypeLabel type={item.type} />
        <VisibilityLabel visibility={item.visibility} />
        <span className={styles.subtle}>
          Updated {formatDateTime(item.updatedAt)} by {item.updatedBy}
        </span>
      </div>
    </header>
  );
}

function InfoCard({ item }: { item: ContentDetail }) {
  return (
    <section className={styles.card} aria-label="Item information">
      <h2 className={styles.cardTitle}>Information</h2>
      <dl className={styles.infoList}>
        <div><dt>Content ID</dt><dd className={styles.mono}>{item.id}</dd></div>
        {item.durationSeconds != null && <div><dt>Duration</dt><dd>{formatDuration(item.durationSeconds)}</dd></div>}
        <div><dt>Last updated</dt><dd>{formatDateTime(item.updatedAt)}</dd></div>
        <div><dt>First published</dt><dd>{item.publishedAt ? formatDateTime(item.publishedAt) : '—'}</dd></div>
        <div><dt>Revision</dt><dd>v{item.version}</dd></div>
      </dl>
    </section>
  );
}

function AccessCard({ permissions }: { permissions: PermissionsState }) {
  const rows: Array<[string, boolean]> = [
    ['View content', permissions.canViewContent],
    ['Edit details', permissions.canEditMetadata],
    ['Publish', permissions.canPublish],
    ['Unpublish', permissions.canUnpublish],
  ];
  return (
    <section className={styles.card} aria-label="Your access">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>Your access</h2>
        <span className={styles.rolePill}>{permissions.role ? ROLE_LABEL[permissions.role] : 'Checking…'}</span>
      </div>
      <ul className={styles.accessList}>
        {rows.map(([label, allowed]) => (
          <li key={label} className={allowed ? styles.allowed : styles.denied}>
            <Icon name={allowed ? 'check' : 'lock'} size={14} />
            {label}
            <span className="visually-hidden">{allowed ? ': allowed' : ': not allowed'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className={styles.layout} aria-hidden>
      <span className="visually-hidden" role="status">Loading…</span>
      <div className={styles.main}>
        <div className={`${styles.skeleton} ${styles.skHero}`} />
        <div className={`${styles.skeleton} ${styles.skCard}`} />
      </div>
      <div className={styles.side}>
        <div className={`${styles.skeleton} ${styles.skCard}`} />
      </div>
    </div>
  );
}
