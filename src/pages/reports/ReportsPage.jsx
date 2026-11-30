import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Download, FileText, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { MetricOverview, MetricCard } from '../../components/ui/MetricOverview';
import { OutlinedField } from '../../components/ui/OutlinedField';
import { SectionSkeleton } from '../../components/ui/SectionSkeleton';
import { TenantHeader } from '../../components/ui/TenantHeader';
import { TenantPanel } from '../../components/ui/TenantPanel';
import { ViewTabs } from '../../components/ui/ViewTabs';
import { WorkspaceFilters } from '../../components/ui/WorkspaceFilters';
import { canUsePage } from '../../../shared/dashboardAccess.mjs';
import { downloadTalentCsv } from '../../lib/talentApi';
import { hrmsApi } from '../../lib/api';
import { AttendancePage } from '../attendance/AttendancePage';
import { loadReport, reportGroups } from './reportCatalog';
import './ReportsPage.scss';

const PAGE_SIZE = 25;

function ReportPreview({ report, currentUser, refresh, onRetry }) {
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const financialAdmin = currentUser?.role === 'company_admin';
  const fields = useMemo(() => report.fields.filter(field => !field.adminOnly || financialAdmin), [report.fields, financialAdmin]);
  const statuses = fields.find(field => field.key === 'status')?.options || [];
  const loading = result?.refresh !== refresh;
  const data = loading ? null : result.data;
  const error = loading ? '' : result.error;

  useEffect(() => {
    let active = true;
    loadReport(report, fields).then(data => {
      if (active) setResult({ refresh, data });
    }).catch(error => {
      if (active) setResult({ refresh, error: error.message || 'The report could not be loaded.' });
    });
    return () => { active = false; };
  }, [report, fields, refresh]);

  const people = new Map();
  for (const person of data?.people || []) {
    const name = [person.first_name, person.last_name].filter(Boolean).join(' ') || person.name || person.username;
    if (name && (person.userid || person.user_id)) people.set(person.userid || person.user_id, name);
    if (name && person.employee_id) people.set(person.employee_id, name);
  }
  const references = Object.fromEntries(Object.entries(data?.references || {}).map(([id, rows]) => [id, new Map(rows.map(row => [row.id, row.title]))]));
  const dateLength = report.month ? 7 : 10;
  const invalidRange = Boolean(from && to && from > to);
  const query = search.trim().toLowerCase();
  const displayValue = (record, field) => {
    const value = record[field.key];
    if (field.type === 'employee') return people.get(value) || value || '';
    if (field.type === 'reference') return references[field.collection]?.get(value) || '';
    if (field.type === 'minor') return value == null ? '' : (Number(value) / 100).toFixed(2);
    return value ?? '';
  };
  const matches = invalidRange ? [] : (data?.records || []).filter(record => {
    const start = (record[report.dateKey] || '').slice(0, dateLength);
    const end = (record[report.endKey] || start).slice(0, dateLength);
    return (!from || end >= from.slice(0, dateLength)) && (!to || Boolean(start && start <= to.slice(0, dateLength)))
      && (!query || fields.some(field => String(displayValue(record, field)).toLowerCase().includes(query)));
  });
  const statusOptions = [...new Set([...statuses, ...(data?.records || []).map(record => record.status).filter(Boolean)])];
  const records = status ? matches.filter(record => record.status === status) : matches;
  const pages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const offset = (currentPage - 1) * PAGE_SIZE;
  const visibleFields = fields.filter(field => field.type !== 'textarea');
  const changeFilter = setter => value => { setter(value); setPage(1); };
  const clearFilters = () => { setSearch(''); setStatus(''); setFrom(''); setTo(''); setPage(1); };
  const auditDates = report.api ? ['created_at', 'updated_at'] : [];
  const exportCsv = () => downloadTalentCsv(
    report.id + '-report.csv',
    [...fields.map(field => field.label), ...(report.api ? ['Created at', 'Updated at'] : [])],
    records.map(record => [...fields.map(field => displayValue(record, field)), ...auditDates.map(key => record[key])]),
  );

  return <div className="report-detail">
    <TenantPanel title={report.label} className="report-preview" subtitle={loading || error || invalidRange ? undefined : records.length.toLocaleString('en-IN') + (records.length === 1 ? ' matching record' : ' matching records')} controls={
      <Button size="sm" variant="colored" icon={Download} disabled={loading || !records.length} onClick={exportCsv}>Download CSV</Button>
    }>
      <WorkspaceFilters search={search} onSearch={changeFilter(setSearch)} searchLabel="Search this report" active={Boolean(search || status || from || to)} onReset={clearFilters}>
        <OutlinedField label={report.month ? 'From month' : report.api ? 'Created from' : 'From date'} type={report.month ? 'month' : 'date'} value={from} onChange={event => changeFilter(setFrom)(event.target.value)} />
        <OutlinedField label={report.month ? 'Through month' : report.api ? 'Created through' : 'Through date'} type={report.month ? 'month' : 'date'} min={from || undefined} value={to} onChange={event => changeFilter(setTo)(event.target.value)} />
        {statusOptions.length > 0 && <OutlinedField as="select" label="Status" value={status} onChange={event => changeFilter(setStatus)(event.target.value)}>
          <option value="">All statuses</option>
          {statusOptions.map(value => <option key={value}>{value}</option>)}
        </OutlinedField>}
      </WorkspaceFilters>
      <SectionSkeleton loading={loading}>
        {loading ? <div className="tenant-empty" role="status">Loading report data</div>
          : error ? <div className="tenant-empty" role="alert">{error} <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button></div>
          : invalidRange ? <div className="tenant-empty" role="alert">The end of the range must be on or after the start.</div>
          : !records.length ? <div className="tenant-empty">No records match this report.</div>
          : <>
            <div className="table-container report-table" role="region" aria-label={report.label + ' results'} tabIndex={0}>
              <table className="table">
                <thead><tr>{visibleFields.map(field => <th scope="col" key={field.key}>{field.label}</th>)}</tr></thead>
                <tbody>{records.slice(offset, offset + PAGE_SIZE).map(record => <tr key={record[report.idKey || 'id']}>
                  {visibleFields.map(field => <td key={field.key}>{displayValue(record, field)}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
            {pages > 1 && <div className="tenant-panel-footer" role="group" aria-label="Report pagination">
              <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, records.length)} of {records.length}</span>
              <div className="report-pagination">
                <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                <span>Page {currentPage} of {pages}</span>
                <Button variant="outline" size="sm" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</Button>
              </div>
            </div>}
          </>}
      </SectionSkeleton>
    </TenantPanel>
    {!error && !invalidRange && (loading || matches.length > 0) && <MetricOverview loading={loading} aria-label="Report summary">
      <MetricCard label="Matching records" icon={FileText} value={matches.length} caption="Within the date and search filters" onClick={status ? () => changeFilter(setStatus)('') : undefined} />
      {statusOptions.map(value => <MetricCard key={value} label={value} icon={FileText} value={matches.filter(record => record.status === value).length} caption="Filter by status" aria-pressed={status === value} onClick={() => changeFilter(setStatus)(status === value ? '' : value)} />)}
    </MetricOverview>}
  </div>;
}

export function ReportsPage({ currentUser, onNavigate, onShowToast }) {
  const groups = useMemo(() => reportGroups(currentUser), [currentUser]);
  const [category, setCategory] = useState('workforce');
  const [selected, setSelected] = useState({});
  const [refresh, setRefresh] = useState(0);
  const group = groups.find(item => item.id === category) || groups[0];
  const report = group.reports.find(item => item.id === selected[group.id]) || group.reports[0];
  const retry = () => setRefresh(value => value + 1);

  return <div className="reports-workspace">
    <TenantHeader settings={{
      subheading: 'COMPANY INSIGHTS',
      heading: 'Reports',
      paragraph: 'Browse, filter, and export records across your workspace.',
      refresh: { label: 'Refresh report' },
      buttons: [{ id: 'analytics', label: 'HR Analytics', variant: 'outline', visible: Boolean(onNavigate && canUsePage(currentUser, 'hr-analytics')) }],
    }} actions={{
      refresh: { icon: RefreshCw, onClick: retry },
      analytics: { icon: ArrowUpRight, onClick: () => onNavigate('hr-analytics') },
    }} />
    <ViewTabs variant="segmented-outline" label="Report categories" tabs={groups} value={group.id} onChange={setCategory} />
    {group.reports.length > 1 && <ViewTabs
      variant="segmented"
      label={`${group.label} reports`}
      tabs={group.reports}
      value={report.id}
      onChange={id => setSelected(current => ({ ...current, [group.id]: id }))}
    />}
    {report.id === 'attendance' || report.id === 'leave'
      ? <AttendancePage key={report.id} reportMode teamMatrixOnly={report.id === 'leave'} api={hrmsApi} currentUser={currentUser} onShowToast={onShowToast} refreshVersion={refresh} />
      : <ReportPreview key={report.id} report={report} currentUser={currentUser} refresh={refresh} onRetry={retry} />}
  </div>;
}
