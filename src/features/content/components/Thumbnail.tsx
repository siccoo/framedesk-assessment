import { Icon } from "../../../components/Icon";
import type { ContentType } from "../../../graphql/types";
import { formatDuration } from "../../../lib/format";
import { TYPE_META } from "../labels";
import styles from "./Thumbnail.module.css";

interface ThumbnailProps {
  url: string | null;
  type: ContentType;
  size?: "sm" | "lg";
  durationSeconds?: number | null;
  processing?: boolean;
}

/** 16:9 thumbnail. `url === null` means the media service failed for this field (partial response). */
export function Thumbnail({
  url,
  type,
  size = "sm",
  durationSeconds,
  processing,
}: ThumbnailProps) {
  return (
    <div className={`${styles.thumb} ${styles[size]}`}>
      {url ? (
        <img src={url} alt="" className={styles.img} />
      ) : (
        <div className={styles.missing} title="Thumbnail unavailable">
          <Icon name={TYPE_META[type].icon} size={size === "lg" ? 28 : 16} />
          {size === "lg" && <span>Thumbnail unavailable</span>}
        </div>
      )}
      <span className={styles.typeChip} aria-hidden>
        <Icon name={TYPE_META[type].icon} size={size === "lg" ? 14 : 11} />
      </span>
      {durationSeconds != null && size === "lg" && (
        <span className={styles.duration}>
          {formatDuration(durationSeconds)}
        </span>
      )}
      {processing && size === "lg" && (
        <div className={styles.processingVeil} aria-hidden />
      )}
    </div>
  );
}
