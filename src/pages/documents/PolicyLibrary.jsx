import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Download, Edit3, Eye, EyeOff, FileText, FolderOpen, Send, ShieldCheck, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { MetricCard, MetricOverview } from '../../components/ui/MetricOverview';
import { Modal } from '../../components/ui/Modal';
import { OutlinedField } from '../../components/ui/OutlinedField';
import { SectionSkeleton } from '../../components/ui/SectionSkeleton';
import { TenantPanel } from '../../components/ui/TenantPanel';
import { UniversalSearch } from '../../components/ui/UniversalSearch';
import { ViewTabs } from '../../components/ui/ViewTabs';
import { documentReview } from '../../../shared/documentReview.mjs';
import { istDay } from '../../../shared/overviewModel.mjs';
import './PolicyLibrary.scss';

const columns = [
  ['name', 'Name'], ['category', 'Category'],
  ['status', 'Status'], ['updated', 'Last updated'],
];
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const dateLabel = value => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '—';
const isActive = policy => policy.is_active !== false && policy.active !== false && policy.status !== 'disabled';
const categoryOf = policy => policy.category || 'General';
const statusTone = { Published: 'success', Draft: 'info', 'Review due': 'warning', Expired: 'danger', Unpublished: 'neutral' };
const stageFor = policy => {
  const review = documentReview(policy);
  return !review.draft ? 'library' : review.origin === 'ai' ? 'ai' : 'human';
};

function acknowledgementOf(policy) {
  if (!policy.mandatory_acknowledgement || policy.acknowledged_count == null || policy.acknowledgement_total == null) return null;
  const total = Number(policy.acknowledgement_total), count = Number(policy.acknowledged_count);
  if (!Number.isFinite(count) || !Number.isFinite(total) || total <= 0 || count < 0 || count > total) return null;
  return { pending: total - count };
}

export function PolicyLibrary({ policies, stage, onStage, categories, departments, loading, error, onRetry, pendingTitle, onCreate, onAskAi, onSettings, onAddCategory, onView, onDownload, onEdit, onPublish, onDelete }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState({ key: 'updated', ascending: false });
  const [selected, setSelected] = useState(new Set());
  const [deleting, setDeleting] = useState([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const selectAll = useRef(null);
  const searchInput = useRef(null);
  const filterAnchor = useRef(null);
  const filterPopover = useRef(null);
  const today = istDay();
  const cutoffDate = new Date(`${today}T12:00:00Z`);
  cutoffDate.setUTCDate(cutoffDate.getUTCDate() + 30);
  const cutoff = cutoffDate.toISOString().slice(0, 10);
  const rows = policies.map(policy => {
    const draft = documentReview(policy).draft;
    const published = !draft && isActive(policy);
    const due = published && Boolean(policy.review_date && policy.review_date >= today && policy.review_date <= cutoff);
    const expired = published && Boolean(policy.expiry_date && policy.expiry_date < today);
    const status = draft ? 'Draft' : !published ? 'Unpublished' : expired ? 'Expired' : due ? 'Review due' : 'Published';
    return { policy, published, due: due && !expired, status, name: policy.title || '', category: categoryOf(policy), owner: policy.owner || policy.uploaded_by || '', updated: policy.updated_at || policy.approved_at || policy.created_at || '', acknowledged: acknowledgementOf(policy) };
  });
  const stageRows = rows.filter(row => stageFor(row.policy) === stage);
  const visible = stageRows.filter(row => {
    const { policy } = row;
    return (!filters.category || row.category === filters.category)
      && (!filters.status || row.status === filters.status)
      && (!filters.department || !policy.applicable_departments?.length || policy.applicable_departments.includes(filters.department))
      && (!filters.due || row.due)
      && [row.name, row.category, row.owner, policy.file_name, policy.description].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase());
  }).sort((a, b) => {
    const left = a[sort.key];
    const right = b[sort.key];
    if (left == null || right == null) return left == null ? right == null ? 0 : 1 : -1;
    return (String(left).localeCompare(String(right), undefined, { numeric: true })) * (sort.ascending ? 1 : -1);
  });
  const selectedRows = visible.filter(row => selected.has(row.policy.id));
  const allSelected = visible.length > 0 && selectedRows.length === visible.length;
  const partlySelected = selectedRows.length > 0 && !allSelected;
  useEffect(() => { if (selectAll.current) selectAll.current.indeterminate = partlySelected; }, [partlySelected, loading]);
  useEffect(() => {
    const focusSearch = event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || document.querySelector('dialog[open]') || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      searchInput.current?.focus();
    };
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  const activeFilters = Object.entries(filters).filter(([, value]) => value);
  const setFilter = (name, value) => { setFilters(current => ({ ...current, [name]: value })); setSelected(new Set()); };
  const clearFilters = () => { setFilters({}); setSearch(''); setSelected(new Set()); };
  const published = rows.filter(row => row.published);
  const required = published.filter(row => row.policy.mandatory_acknowledgement);
  const pendingKnown = required.every(row => row.acknowledged);
  const pending = pendingKnown ? required.reduce((sum, row) => sum + row.acknowledged.pending, 0) : '—';

  async function applyMany(items, action) {
    if (busy) return;
    setBusy(true);
    setActionError('');
    const failed = [];
    for (const row of items) {
      try { await action(row.policy); }
      catch (error) { failed.push(`${row.name}: ${error.message}`); }
    }
    setBusy(false);
    setSelected(new Set());
    setDeleting([]);
    if (failed.length) setActionError(failed.join(' '));
  }

  return <>
    <MetricOverview loading={loading} aria-label="Policy summary">
      <MetricCard icon={FolderOpen} label="Total policies" value={error ? '—' : rows.length} caption="Includes drafts" />
      <MetricCard icon={ShieldCheck} label="Published" value={error ? '—' : published.length} caption="Available to employees" />
      <MetricCard icon={FileText} label="Pending acknowledgement" value={error ? '—' : pending} caption={pendingKnown ? 'Outstanding employee acknowledgements' : 'Tracking data unavailable'} />
      <MetricCard icon={CalendarClock} label="Review due" value={error ? '—' : rows.filter(row => row.due).length} caption="Next 30 days" />
    </MetricOverview>

    <TenantPanel className="policy-library" title="Company policy library">
      <div className="policy-library__toolbar">
        <ViewTabs label="Policy review stages" value={stage} onChange={value => { onStage(value); clearFilters(); }} tabs={[
          { id: 'library', label: 'Finalized' }, { id: 'human', label: 'Human drafts' }, { id: 'ai', label: 'AI drafts' },
        ].map(item => ({ ...item, count: policies.filter(policy => stageFor(policy) === item.id).length }))} />
        <UniversalSearch ref={searchInput} className="policy-library__search" label="Search policies" placeholder="Search policies..." value={search} onChange={value => { setSearch(value); setSelected(new Set()); }} trailing={<kbd title="Press slash to search">/</kbd>} />
        <Button id="policy-filter-trigger" aria-expanded={filtersOpen} size="sm" variant="outline" icon={SlidersHorizontal} aria-controls="policy-filters" onClick={event => {
          filterAnchor.current = event.currentTarget;
          const popover = filterPopover.current;
          const rect = event.currentTarget.getBoundingClientRect();
          const maxLeft = Math.max(12, window.innerWidth - Math.min(340, window.innerWidth - 24) - 12);
          popover.style.setProperty('--policy-filter-left', `${Math.max(12, Math.min(rect.right - 340, maxLeft))}px`);
          popover.style.setProperty('--policy-filter-top', `${rect.bottom + 8}px`);
          popover.togglePopover();
        }}>Filters{activeFilters.length > 0 && <span className="policy-filter-count">{activeFilters.length}</span>}</Button>
        <div id="policy-filters" ref={filterPopover} className="policy-filter-popover card" popover="auto" onToggle={event => setFiltersOpen(event.newState === "open")} aria-label="Policy filters">
          <OutlinedField as="select" label="Category" value={filters.category || ''} onChange={event => setFilter('category', event.target.value)}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</OutlinedField>
          <OutlinedField as="select" label="Status" value={filters.status || ''} onChange={event => setFilter('status', event.target.value)}><option value="">All statuses</option>{Object.keys(statusTone).map(value => <option key={value}>{value}</option>)}</OutlinedField>
          <OutlinedField as="select" label="Department" value={filters.department || ''} onChange={event => setFilter('department', event.target.value)}><option value="">All departments</option>{departments.map(value => <option key={value}>{value}</option>)}</OutlinedField>
          <label className="policy-review-filter"><input type="checkbox" checked={Boolean(filters.due)} onChange={event => setFilter('due', event.target.checked)} />Review due in the next 30 days</label>
          <div className="policy-filter-actions"><Button size="sm" variant="fadeout" onClick={onAddCategory}>Add category</Button><Button size="sm" variant="fadeout" onClick={onSettings}>Assistant settings</Button><Button size="sm" variant="outline" onClick={() => { filterPopover.current.hidePopover(); filterAnchor.current?.focus(); }}>Done</Button></div>
        </div>
      </div>
      {activeFilters.length > 0 && <div className="policy-active-filters" aria-label="Active filters">
        {activeFilters.map(([key, value]) => <button key={key} type="button" className="policy-filter-chip" aria-label={`Remove ${key === 'due' ? 'review due' : value} filter`} onClick={() => setFilter(key, '')}>{key === 'due' ? 'Review due' : value}<span aria-hidden="true">×</span></button>)}
        <button type="button" className="policy-clear-filters" onClick={clearFilters}>Clear all</button>
      </div>}
      {selectedRows.length > 0 && !loading && <div className="tenant-panel-tools policy-bulk-actions">
        <span role="status">{selectedRows.length} selected</span>
        <Button size="sm" variant="outline" icon={Download} disabled={busy} onClick={() => applyMany(selectedRows, onDownload)}>Download</Button>
        <Button size="sm" variant="outline" disabled={busy || !selectedRows.some(row => row.published)} onClick={() => applyMany(selectedRows.filter(row => row.published), policy => onPublish(policy, false))}>Unpublish</Button>
        <Button size="sm" variant="danger" icon={Trash2} disabled={busy} onClick={() => setDeleting(selectedRows)}>Delete</Button>
      </div>}
      {actionError && <p className="policy-action-error" role="alert">{actionError}</p>}
      {pendingTitle && stage === 'ai' && <p className="policy-action-error" role="status">Generating {pendingTitle}…</p>}
      <SectionSkeleton loading={loading} mode="skeleton">
        {loading ? <div className="policy-table-skeleton" role="status" aria-label="Loading policies">{Array.from({ length: 5 }, (_, i) => <span className="skeleton" key={i} />)}</div>
          : error ? <div className="vault-empty" role="alert"><h3>{error}</h3><Button variant="outline" onClick={onRetry}>Retry</Button></div>
          : !visible.length ? <div className="vault-empty">
            {stage === 'ai' ? <Sparkles size={28} aria-hidden="true" /> : stage === 'human' ? <Edit3 size={28} aria-hidden="true" /> : <FolderOpen size={28} aria-hidden="true" />}
            <h3>{search || activeFilters.length ? 'No policies match your filters.' : stage === 'human' ? 'No human drafts yet.' : stage === 'ai' ? 'No AI drafts yet.' : 'No finalized policies yet.'}</h3>
            <Button variant="outline" onClick={search || activeFilters.length ? clearFilters : stage === 'ai' ? onAskAi : onCreate}>{search || activeFilters.length ? 'Clear all' : stage === 'ai' ? 'Generate with AI' : 'Create draft'}</Button>
          </div> : <div className="policy-table-scroll">
            <table className="table policy-table" aria-label="Company policies">
              <thead><tr>
                <th scope="col"><input ref={selectAll} type="checkbox" aria-label="Select all matching policies" checked={allSelected} onChange={event => setSelected(event.target.checked ? new Set(visible.map(row => row.policy.id)) : new Set())} /></th>
                {columns.map(([key, label]) => <th scope="col" key={key} aria-sort={sort.key === key ? sort.ascending ? 'ascending' : 'descending' : 'none'}>
                  <button type="button" onClick={() => setSort(current => ({ key, ascending: current.key === key ? !current.ascending : true }))}>{label}{sort.key === key && (sort.ascending ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}</button>
                </th>)}<th scope="col" className="policy-action-heading">Actions</th>
              </tr></thead>
              <tbody>{visible.map(row => {
                const { policy } = row;
                return <tr key={policy.id} data-selected={selected.has(policy.id) || undefined}>
                  <td className="policy-select-cell"><input type="checkbox" aria-label={`Select ${row.name}`} checked={selected.has(policy.id)} onChange={() => setSelected(current => {
                    const next = new Set(current); if (next.has(policy.id)) next.delete(policy.id); else next.add(policy.id); return next;
                  })} /></td>
                  <th scope="row" className="policy-name-cell"><div className="policy-file"><FileText size={18} aria-hidden="true" /><div><strong>{row.name}</strong><div className="policy-file-chips">{[policy.format, policy.file_size].filter(Boolean).map((value, index) => <span key={`${value}:${index}`}>{value}</span>)}</div></div></div></th>
                  <td data-label="Category">{row.category}</td>
                  <td data-label="Status"><Badge variant={statusTone[row.status]} className="policy-status">{row.status}</Badge></td>
                  <td data-label="Last updated">{dateLabel(row.updated)}</td>
                  <td className="policy-action-cell"><div role="group" aria-label={`Actions for ${row.name}`}>
                    <Button iconOnly icon={Eye} size="sm" variant="fadeout" title="View policy" aria-label={`View ${row.name}`} onClick={() => onView(policy)} />
                    <Button iconOnly icon={Download} size="sm" variant="fadeout" title="Download policy" aria-label={`Download ${row.name}`} disabled={busy || !policy.file_url} onClick={() => applyMany([row], onDownload)} />
                    <Button iconOnly icon={Edit3} size="sm" variant="fadeout" title="Edit policy" aria-label={`Edit ${row.name}`} disabled={busy} onClick={() => onEdit(policy)} />
                    <Button iconOnly icon={row.published ? EyeOff : Send} size="sm" variant="fadeout" title={row.published ? "Unpublish policy" : "Publish policy"}
                      aria-label={`${row.published ? "Unpublish" : "Publish"} ${row.name}`} disabled={busy} onClick={() => applyMany([row], () => onPublish(policy, !row.published))} />
                    <Button iconOnly icon={Trash2} size="sm" variant="fadeout" title="Delete policy" aria-label={`Delete ${row.name}`} disabled={busy} onClick={() => setDeleting([row])} />
                  </div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
      </SectionSkeleton>
    </TenantPanel>
    <ConfirmDialog isOpen={deleting.length > 0} title={deleting.length === 1 ? `Delete ${deleting[0].name}?` : `Delete ${deleting.length} policies?`} message={deleting.length === 1 ? 'This removes the policy from the vault. Its original file stays in storage.' : deleting.map(row => row.name).join(', ')} confirmLabel="Delete" confirmVariant="danger" busy={busy} onCancel={() => setDeleting([])} onConfirm={() => applyMany(deleting, onDelete)} />
  </>;
}
