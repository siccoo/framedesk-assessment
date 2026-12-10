import { Link, useLocation } from 'react-router-dom';
import type { ContentSummary } from '../../../graphql/types';
import { formatDateTime } from '../../../lib/format';
import { ProcessingIndicator, StatusBadge, TypeLabel, VisibilityLabel } from '../components/ContentBadges';
import { Thumbnail } from '../components/Thumbnail';
import { usePendingStatusChange } from '../publishing/pendingActions';
import styles from './ContentList.module.css';

interface ContentTableProps {
  items: ContentSummary[];
  /** True while showing the previous filter's rows during a refetch. */
  stale?: boolean;
}

/**
 * Semantic table on wide screens; each row restyles to a card on narrow screens (CSS only),
 * so there is a single DOM for assistive tech. The title link stretches over the row.
 */
export function ContentTable({ items, stale = false }: ContentTableProps) {
  return (
    <div className={styles.tableWrap} aria-busy={stale || undefined}>
      <table className={`${styles.table} ${stale ? styles.stale : ''}`}>
        <thead>
          <tr>
            <th scope="col">Content</th>
            <th scope="col">Status</th>
            <th scope="col">Visibility</th>
            <th scope="col">Processing</th>
            <th scope="col">Last updated</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <ContentRow key={item.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ContentRow({ item }: { item: ContentSummary }) {
  const location = useLocation();
  const pending = usePendingStatusChange(item.workspaceId, item.id);
  return (
    <tr className={styles.row}>
      <td className={styles.titleTd}>
        <div className={styles.titleCell}>
          <Thumbnail url={item.thumbnailUrl} type={item.type} />
          <div className={styles.titleText}>
            <Link
              to={`/w/${item.workspaceId}/content/${item.id}`}
              state={{ fromSearch: location.search }}
              className={styles.rowLink}
            >
              {item.title}
            </Link>
            <TypeLabel type={item.type} />
          </div>
        </div>
      </td>
      <td data-label="Status">
        <StatusBadge status={item.status} pending={pending} />
      </td>
      <td data-label="Visibility">
        <VisibilityLabel visibility={item.visibility} />
      </td>
      <td data-label="Processing">
        <ProcessingIndicator processing={item.processing} compact />
      </td>
      <td data-label="Updated" className={styles.dateCell}>
        <time dateTime={item.updatedAt}>{formatDateTime(item.updatedAt)}</time>
      </td>
    </tr>
  );
}

export function ContentTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className={styles.tableWrap} aria-hidden>
      <div className={styles.skeletonHead} />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.skeletonRow}>
          <span className={`${styles.shimmer} ${styles.skThumb}`} />
          <span className={styles.skLines}>
            <span className={styles.shimmer} style={{ width: `${55 + ((i * 17) % 30)}%` }} />
            <span className={styles.shimmer} style={{ width: '22%' }} />
          </span>
          <span className={`${styles.shimmer} ${styles.skPill}`} />
          <span className={`${styles.shimmer} ${styles.skPill}`} />
        </div>
      ))}
    </div>
  );
}
