import { SectionSkeleton } from '../../components/ui/SectionSkeleton';
import { Users as MiUsers, UserPlus as MiUserPlus, UserMinus as MiUserMinus, Fingerprint as MiFingerprint } from 'lucide-react';
import { MetricOverview, MetricCard } from '../../components/ui/MetricOverview';
import { TenantHeader } from '../../components/ui/TenantHeader';
import { TenantPanel } from '../../components/ui/TenantPanel';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Building2, Clock, Download, RefreshCw, Save, Wallet } from 'lucide-react';
import { ResponsiveContainer, ComposedChart, Area, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { ChartLegend } from '../../components/charts/ChartLegend';
import { chartPalette } from '../../components/charts/chartColors';
import { Button } from '../../components/ui/Button';
import { OutlinedField } from '../../components/ui/OutlinedField';
import { ViewTabs } from '../../components/ui/ViewTabs';
import { operationsApi } from '../../lib/operationsApi';
import { downloadTalentCsv } from '../../lib/talentApi';
import '../talent/TalentWorkspace.scss';
import './OperationsPage.scss';
const month = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
const money = value => Number(value).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const chartTick = { fontSize: 11, fill: 'var(--color-gray-500)' };

function AnalyticsChart({ data, category, series, secondaryUnit, label, currency }) {
  const gradientId = useId();
  const entries = series.map((item, index) => ({ ...item, color: chartPalette[index % chartPalette.length] }));
  return <div className="operations-trend" role="group" aria-label={label}>
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart data={data} accessibilityLayer margin={{ top: 18, right: 12, bottom: 8, left: 0 }}>
        <defs>
          {entries.filter(item => item.line).map(({ key, color }) => <linearGradient key={key} id={gradientId + key} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.24} />
            <stop offset="55%" stopColor={color} stopOpacity={0.09} />
            <stop offset="100%" stopColor={color} stopOpacity={0.01} />
          </linearGradient>)}
        </defs>
        <CartesianGrid stroke="var(--color-gray-100)" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey={category} minTickGap={24} tickMargin={12} tickLine={false} axisLine={false} tick={chartTick} />
        <YAxis width={50} axisLine={false} tickLine={false} tick={chartTick} />
        {secondaryUnit && <YAxis yAxisId="secondary" orientation="right" width={48} axisLine={false} tickLine={false} unit={secondaryUnit} tick={chartTick} />}
        <Tooltip contentStyle={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: 'var(--radius-input)', fontSize: 12, boxShadow: 'var(--shadow-main)' }} cursor={{ stroke: 'var(--color-gray-300)', strokeDasharray: '4 4', fill: 'transparent' }} formatter={currency ? value => `${currency} ${money(value)}` : undefined} />
        <Legend content={<ChartLegend items={entries.map(({ key, name, color }) => ({ id: key, label: name, color }))} />} />
        {entries.map(({ key, name, line, secondary, color }) => line
          ? <Area key={key} type="monotoneX" dataKey={key} name={name} stroke={color} fill={`url(#${gradientId + key})`} strokeWidth={2} activeDot={{ r: 4, stroke: 'var(--color-surface)', strokeWidth: 2 }} yAxisId={secondary ? 'secondary' : 0} isAnimationActive={false} />
          : <Bar key={key} dataKey={key} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />)}
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

function reportCharts(tab, report, payrollRows) {
  if (tab === 'headcount') return [{ data: report.monthly, category: 'month', label: 'Monthly headcount and attrition', secondaryUnit: '%', series: [
    { key: 'closing', name: 'Closing headcount', line: true },
    { key: 'joined', name: 'Joiners' },
    { key: 'attrition', name: 'Attrition %', line: true, secondary: true },
  ] }];
  if (tab === 'attendance') return [{ data: report.monthly, category: 'month', label: 'Monthly attendance', secondaryUnit: ' h', series: [
    { key: 'punch_days', name: 'Punch days' },
    { key: 'hours', name: 'Completed hours', line: true, secondary: true },
    { key: 'open_punches', name: 'Open punches' },
  ] }];
  if (tab === 'departments') return [{ data: report.departments, category: 'department', label: 'Current employees by department', series: [{ key: 'employees', name: 'Current employees' }] }];

  const groups = Map.groupBy(payrollRows, row => row.currency);
  return [...groups].map(([currency, rows]) => ({
    currency,
    data: rows,
    category: 'period',
    label: `Payroll totals in ${currency}`,
    series: [
      { key: 'gross', name: `Gross (${currency})` },
      { key: 'net', name: `Net (${currency})` },
      { key: 'deductions', name: `Deductions (${currency})` },
    ],
  }));
}
export function HRAnalyticsPage() {
  const [from,setFrom]=useState(()=>`${new Date().getFullYear()}-01`), [to,setTo]=useState(()=>month(new Date()));
  const [data,setData]=useState(null), [views,setViews]=useState([]), [loading,setLoading]=useState(true), [error,setError]=useState(''), [tab,setTab]=useState('headcount'), [version,setVersion]=useState(0);
  const [viewTitle,setViewTitle]=useState(''), [saving,setSaving]=useState(false), [saveError,setSaveError]=useState(''), [notice,setNotice]=useState('');
  const seq=useRef(0);
  useEffect(()=>{const request=++seq.current;setLoading(true);setError('');if(!from || !to || from>to){setError('Select a start month on or before the end month.');setLoading(false);return;}
    Promise.all([operationsApi.analytics(from,to),operationsApi.views()]).then(([report,saved])=>{if(request===seq.current){setData(report);setViews(saved);}}).catch(e=>{if(request===seq.current)setError(e.message);}).finally(()=>{if(request===seq.current)setLoading(false);});return()=>{seq.current++;};
  },[from,to,version]);
  const shown=!loading && !error && data;
  const tabs = [
    { id: 'headcount', label: 'Headcount & attrition', icon: MiUsers },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'payroll', label: 'Payroll', icon: Wallet },
    { id: 'departments', label: 'Departments', icon: Building2 },
  ];
  const headings=tab==='headcount'?['Month','Opening headcount','Closing headcount','Joiners','Exits','Attrition %']:tab==='attendance'?['Month','Recorded punch days','Completed punch hours','Open punches']:tab==='departments'?['Department','Current employees']:['Source','Month','Currency','Status','Records','Gross','Deductions','Net'];
  const records=!shown?[]:tab==='headcount'?data.monthly.map(r=>[r.month,r.opening,r.closing,r.joined,r.left,r.attrition===null?'N/A':r.attrition]):tab==='attendance'?data.monthly.map(r=>[r.month,r.punch_days,r.hours || 0,r.open_punches]):tab==='departments'?data.departments.map(r=>[r.department,r.employees]):[...data.salaryLedger.map(r=>['Payroll Studio',r.month,r.currency,r.status,r.records,money(r.gross),money(r.deductions),money(r.net)]),...data.payroll.map(r=>['Core payroll',r.month,r.currency,r.status,r.records,money(r.gross),money(r.deductions),money(r.net)])];
  const payrollRows = shown && tab === 'payroll' ? [
    ...data.salaryLedger.map(row => ({ ...row, period: `${row.month} / Studio / ${row.status}` })),
    ...data.payroll.map(row => ({ ...row, period: `${row.month} / Core / ${row.status}` })),
  ] : [];
  const charts = shown ? reportCharts(tab, data, payrollRows).filter(chart => chart.data.length) : [];
  async function saveView(event){event.preventDefault();setSaving(true);setSaveError('');setNotice('');try{const view=await operationsApi.saveView(viewTitle,from,to);setViews(old=>[view,...old]);setViewTitle('');setNotice('View saved.');}catch(e){setSaveError(e.message);}finally{setSaving(false);}}
  return <div className="talent-workspace operations-workspace analytics-workspace"><TenantHeader
        settings={{
          subheading: "COMPANY INSIGHTS",
          heading: "HR Analytics",
          paragraph: "Explore employee trends, recorded attendance, and saved payroll totals.",
          refresh: { label: "Refresh analytics" },
          buttons: [
            { id: 'action1', label: "Export CSV", variant: "outline" }
          ]
        }}
        actions={{
          refresh: { "icon": RefreshCw, "loading": loading, "onClick": ()=>setVersion(v=>v+1) },
          action1: { "icon": Download, "disabled": !shown || !records.length, "onClick": ()=>downloadTalentCsv(`hr-${tab}-${from}-${to}.csv`,headings,records) }
        }}
      />
    {error && <div role="alert" className="talent-alert">{error}<Button variant="outline" onClick={() => setVersion(v => v + 1)}>Retry</Button></div>}
    <MetricOverview loading={loading} aria-label="HR summary">{[['Current headcount',shown?data.currentHeadcount:'—','Excludes inactive employees'],['Joiners in range',shown?data.monthly.reduce((s,r)=>s+r.joined,0):'—','Based on recorded joining dates'],['Exits in range',shown?data.monthly.reduce((s,r)=>s+r.left,0):'—','Recorded exit dates / completed exit plans'],['Punch days',shown?data.monthly.reduce((s,r)=>s+r.punch_days,0):'—','Recorded employee-days in range']].map(([label,value,detail], index)=><MetricCard key={label} label={label} icon={[MiUsers, MiUserPlus, MiUserMinus, MiFingerprint][index]} value={value} caption={detail} />)}</MetricOverview>
    <div className="workspace-grid analytics-report-layout">
      <TenantPanel className="analytics-date-range" title="Date range" subtitle="Select up to 24 months.">
        <div className="talent-editor-body">
          <div className="analytics-filter-grid">
            <OutlinedField label="From month" type="month" value={from} onChange={event => setFrom(event.target.value)} />
            <OutlinedField label="Through month" type="month" min={from} value={to} onChange={event => setTo(event.target.value)} />
            <div className="analytics-saved-views">
              <OutlinedField as="select" label="Saved views" value="" onChange={event => {
                const view = views.find(item => item.id === event.target.value);
                if (view) { setFrom(view.from_month); setTo(view.to_month); }
              }}>
                <option value="">Select saved date range</option>
                {views.map(view => <option key={view.id} value={view.id}>{view.title} - {view.from_month} to {view.to_month}</option>)}
              </OutlinedField>
            </div>
            <form className="analytics-save-view" onSubmit={saveView}>
              <OutlinedField label="View name" placeholder="Name this date range" required maxLength={100} value={viewTitle} onChange={event => setViewTitle(event.target.value)} disabled={saving} />
              <Button type="submit" variant="outline" icon={Save} loading={saving} disabled={!shown}>Save view</Button>
            </form>
          </div>
          {saveError && <p role="alert">{saveError}</p>}
          {notice && <p role="status">{notice}</p>}
        </div>
      </TenantPanel>
      <section className="card analytics-report" aria-label="Analytics charts">
        <div className="talent-toolbar">
          <ViewTabs variant="segmented" label="Analytics tabs" tabs={tabs} value={tab} onChange={setTab} />
        </div>
        <SectionSkeleton loading={loading}>
          {loading ? <div className="talent-empty" role="status">Calculating company analytics...</div>
            : error ? <div className="talent-empty">Analytics unavailable.</div>
            : charts.length ? charts.map(chart => <AnalyticsChart key={chart.label} {...chart} />)
            : <div className="talent-empty">No recorded data for this period.</div>}
        </SectionSkeleton>
      </section>
    </div>
  </div>;
}
