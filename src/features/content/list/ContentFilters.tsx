import { useId } from "react";
import { Button } from "../../../components/Button";
import { Icon } from "../../../components/Icon";
import type {
  ContentType,
  PublicationStatus,
  Visibility,
} from "../../../graphql/types";
import type { ListFilters } from "../filters";
import {
  CONTENT_TYPES,
  STATUSES,
  STATUS_META,
  TYPE_META,
  VISIBILITIES,
  VISIBILITY_META,
} from "../labels";
import styles from "./ContentList.module.css";

interface ContentFiltersProps {
  searchDraft: string;
  onSearchChange: (value: string) => void;
  filters: ListFilters;
  onFilterChange: (patch: Partial<ListFilters>) => void;
  onClear: () => void;
  canClear: boolean;
}

export function ContentFilters({
  searchDraft,
  onSearchChange,
  filters,
  onFilterChange,
  onClear,
  canClear,
}: ContentFiltersProps) {
  const id = useId();
  return (
    <div className={styles.toolbar} role="search">
      <div className={styles.searchField}>
        <Icon name="search" size={16} className={styles.searchIcon} />
        <label htmlFor={`${id}-q`} className="visually-hidden">
          Search content
        </label>
        <input
          id={`${id}-q`}
          type="search"
          className={styles.searchInput}
          placeholder="Search titles, descriptions, tags…"
          value={searchDraft}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      <FilterSelect
        label="Type"
        value={filters.type}
        options={CONTENT_TYPES.map((t) => ({
          value: t,
          label: TYPE_META[t].label,
        }))}
        onChange={(type) =>
          onFilterChange({ type: type as ContentType | null })
        }
      />
      <FilterSelect
        label="Status"
        value={filters.status}
        options={STATUSES.map((s) => ({
          value: s,
          label: STATUS_META[s].label,
        }))}
        onChange={(status) =>
          onFilterChange({ status: status as PublicationStatus | null })
        }
      />
      <FilterSelect
        label="Visibility"
        value={filters.visibility}
        options={VISIBILITIES.map((v) => ({
          value: v,
          label: VISIBILITY_META[v].label,
        }))}
        onChange={(visibility) =>
          onFilterChange({ visibility: visibility as Visibility | null })
        }
      />

      {canClear && (
        <Button variant="ghost" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  return (
    <div
      className={`${styles.selectField} ${value ? styles.selectActive : ""}`}
    >
      <label htmlFor={id} className={styles.selectLabel}>
        {label}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
