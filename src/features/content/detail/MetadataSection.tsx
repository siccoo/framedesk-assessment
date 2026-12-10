import { useApolloClient, useMutation } from '@apollo/client';
import { useId, useRef, useState, type FormEvent } from 'react';
import { invalidateWorkspaceContentLists, refreshPermissions } from '../../../apollo/cacheUpdates';
import { Banner } from '../../../components/Banner';
import { Button } from '../../../components/Button';
import { useToast } from '../../../components/toast/ToastProvider';
import { CONTENT_DETAIL_QUERY, UPDATE_CONTENT_METADATA } from '../../../graphql/operations';
import type { ContentDetail, Visibility } from '../../../graphql/types';
import { classifyError, type ClassifiedError } from '../../../lib/errors';
import { TypeLabel, VisibilityLabel } from '../components/ContentBadges';
import { VISIBILITIES, VISIBILITY_META } from '../labels';
import styles from './ContentDetail.module.css';

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1000;

export function MetadataSection({ item, canEdit }: { item: ContentDetail; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const headingId = useId();

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.cardHeader}>
        <h2 id={headingId} className={styles.cardTitle}>Details</h2>
        {!editing && canEdit && (
          <Button size="sm" icon="edit" onClick={() => setEditing(true)}>
            Edit details
          </Button>
        )}
      </div>

      {editing ? (
        <MetadataForm item={item} canEdit={canEdit} onDone={() => setEditing(false)} />
      ) : (
        <dl className={styles.detailsList}>
          <div>
            <dt>Description</dt>
            <dd>{item.description || <span className={styles.subtle}>No description</span>}</dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd><TypeLabel type={item.type} /></dd>
          </div>
          <div>
            <dt>Visibility</dt>
            <dd><VisibilityLabel visibility={item.visibility} /></dd>
          </div>
          <div>
            <dt>Tags</dt>
            <dd>
              {item.tags.length ? (
                <ul className={styles.tags}>
                  {item.tags.map((t) => <li key={t}>{t}</li>)}
                </ul>
              ) : (
                <span className={styles.subtle}>No tags</span>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

interface Draft {
  title: string;
  description: string;
  visibility: Visibility;
  tags: string;
}

const toDraft = (item: ContentDetail): Draft => ({
  title: item.title,
  description: item.description,
  visibility: item.visibility,
  tags: item.tags.join(', '),
});

type FieldErrors = Partial<Record<'title' | 'description', string>>;

function validate(draft: Draft): FieldErrors {
  const errors: FieldErrors = {};
  if (!draft.title.trim()) errors.title = 'Title is required.';
  else if (draft.title.trim().length > TITLE_MAX) errors.title = `Title must be ${TITLE_MAX} characters or fewer.`;
  if (draft.description.length > DESCRIPTION_MAX) errors.description = `Description must be ${DESCRIPTION_MAX} characters or fewer.`;
  return errors;
}

function MetadataForm({ item, canEdit, onDone }: { item: ContentDetail; canEdit: boolean; onDone: () => void }) {
  const id = useId();
  const client = useApolloClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(item));
  /** The server version this draft is based on; sent as expectedVersion. */
  const [baseVersion, setBaseVersion] = useState(item.version);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<ClassifiedError | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [save, { loading }] = useMutation(UPDATE_CONTENT_METADATA, {
    update: (cache) => invalidateWorkspaceContentLists(cache, item.workspaceId),
  });

  const changedRemotely = item.version !== baseVersion;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const loadLatest = async () => {
    const { data } = await client.query({
      query: CONTENT_DETAIL_QUERY,
      variables: { workspaceId: item.workspaceId, id: item.id },
      fetchPolicy: 'network-only',
    });
    if (data?.content) {
      setDraft(toDraft(data.content));
      setBaseVersion(data.content.version);
      setFormError(null);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit || loading) return;
    const errors = validate(draft);
    setFieldErrors(errors);
    setFormError(null);
    if (errors.title) return titleRef.current?.focus();
    if (errors.description) return descriptionRef.current?.focus();

    try {
      await save({
        variables: {
          input: {
            workspaceId: item.workspaceId,
            id: item.id,
            expectedVersion: baseVersion,
            title: draft.title,
            description: draft.description,
            visibility: draft.visibility,
            tags: draft.tags.split(','),
          },
        },
      });
      toast({ tone: 'success', title: 'Details saved' });
      onDone();
    } catch (error) {
      const c = classifyError(error);
      const field = c.extensions.field;
      if (c.kind === 'BAD_USER_INPUT' && (field === 'title' || field === 'description')) {
        setFieldErrors({ [field]: c.message });
        return;
      }
      if (c.kind === 'FORBIDDEN') void refreshPermissions(client, item.workspaceId);
      setFormError(
        c.kind === 'NETWORK'
          ? {
              ...c,
              message:
                'Connection lost, so we couldn’t confirm the save. Retrying is safe: if the first attempt went through, the version check will flag it instead of overwriting.',
            }
          : c,
      );
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate aria-label="Edit details">
      {!canEdit && (
        <Banner tone="warning" title="You can no longer edit this item">
          Your role changed while you were editing. Your unsaved changes are kept below for reference but can’t be saved.
        </Banner>
      )}
      {canEdit && changedRemotely && !formError && (
        <Banner
          tone="info"
          title="This item changed since you started editing"
          actions={<Button size="sm" onClick={() => void loadLatest()}>Load latest (discard my changes)</Button>}
        >
          Saving now will be rejected to avoid overwriting someone else’s changes.
        </Banner>
      )}

      <fieldset className={styles.fieldset} disabled={!canEdit || loading}>
        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor={`${id}-title`}>Title</label>
            <span className={styles.counter} aria-hidden>{draft.title.trim().length}/{TITLE_MAX}</span>
          </div>
          <input
            ref={titleRef}
            id={`${id}-title`}
            className={styles.input}
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            aria-invalid={!!fieldErrors.title}
            aria-describedby={fieldErrors.title ? `${id}-title-err` : undefined}
            required
          />
          {fieldErrors.title && <p id={`${id}-title-err`} className={styles.fieldError}>{fieldErrors.title}</p>}
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor={`${id}-desc`}>Description</label>
            <span className={styles.counter} aria-hidden>{draft.description.length}/{DESCRIPTION_MAX}</span>
          </div>
          <textarea
            ref={descriptionRef}
            id={`${id}-desc`}
            className={styles.input}
            rows={4}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            aria-invalid={!!fieldErrors.description}
            aria-describedby={fieldErrors.description ? `${id}-desc-err` : undefined}
          />
          {fieldErrors.description && <p id={`${id}-desc-err`} className={styles.fieldError}>{fieldErrors.description}</p>}
        </div>

        <fieldset className={styles.radioGroup}>
          <legend>Visibility</legend>
          <div className={styles.radioCards}>
            {VISIBILITIES.map((v) => (
              <label key={v} className={`${styles.radioCard} ${draft.visibility === v ? styles.radioCardActive : ''}`}>
                <input type="radio" name={`${id}-vis`} value={v} checked={draft.visibility === v} onChange={() => set('visibility', v)} />
                <span>
                  <strong>{VISIBILITY_META[v].label}</strong>
                  <small>{VISIBILITY_META[v].hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.field}>
          <label htmlFor={`${id}-tags`}>Tags</label>
          <input
            id={`${id}-tags`}
            className={styles.input}
            value={draft.tags}
            onChange={(e) => set('tags', e.target.value)}
            aria-describedby={`${id}-tags-hint`}
          />
          <p id={`${id}-tags-hint`} className={styles.subtle}>Separate tags with commas. Up to 10.</p>
        </div>
      </fieldset>

      {formError && (
        <Banner
          tone="error"
          title={formError.kind === 'CONFLICT' ? 'Someone else changed this item' : formError.kind === 'FORBIDDEN' ? 'Not allowed' : 'Couldn’t save'}
          actions={formError.kind === 'CONFLICT' ? <Button size="sm" onClick={() => void loadLatest()}>Load latest</Button> : undefined}
        >
          {formError.message}
        </Banner>
      )}

      <div className={styles.formActions}>
        <Button variant="ghost" onClick={onDone} disabled={loading}>Cancel</Button>
        <Button type="submit" variant="primary" loading={loading} disabled={!canEdit}>Save changes</Button>
      </div>
    </form>
  );
}
