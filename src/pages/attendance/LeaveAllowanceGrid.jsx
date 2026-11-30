import React from 'react';
import { chartPalette } from '../../components/charts/chartColors';

const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' });

export function LeaveAllowanceGrid({ columns, rows }) {
  const groups = columns.map((column, index) => ({
    ...column,
    background: `color-mix(in srgb, ${column.color || chartPalette[index % chartPalette.length]} 12%, var(--color-surface))`,
    size: column.dateRange ? 2 : Math.max(1, ...rows.map(row => Math.ceil(Math.max(row.leaveTotals[column.id]?.allowance ?? 0, Number(row.leaveTotals[column.id]?.count) || 0)))),
  }));
  const regular = groups.filter(group => !group.dateRange);
  const parental = groups.filter(group => group.dateRange);
  const summary = regular.length ? [{ id: 'leave-totals', title: 'Approved days', size: regular.length, totals: regular, background: 'var(--color-surface-subtle)' }] : [];
  const orderedGroups = [...regular, ...summary, ...parental];
  const totalOffset = index => ({ '--leave-total-offset': `calc(${regular.length - index - 1} * var(--leave-total-width))` });

  return <div className="attendance-matrix-scroll" role="region" aria-label="Leave allowances by employee" tabIndex={0}>
    <table className="attendance-matrix leave-allowance-grid">
      <colgroup><col /></colgroup>
      {orderedGroups.map(group => <colgroup key={group.id} span={group.size} style={{ backgroundColor: group.background }} />)}
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>Employee</th>
          {orderedGroups.map(group => <th className="leave-group-heading" data-sticky-totals={Boolean(group.totals) || undefined} style={{ '--leave-group-background': group.background }} key={group.id} scope="colgroup" colSpan={group.size}>{group.title}</th>)}
        </tr>
        <tr>{orderedGroups.flatMap(group => group.totals ? group.totals.map((item, index) => <th className="leave-group-heading leave-total-cell" style={totalOffset(index)} key={`total:${item.id}`} scope="col" title={item.title}>{item.code}</th>) : Array.from({ length: group.size }, (_, index) => (
          <th key={`${group.id}:${index}`} scope="col" className="matrix-day-th leave-group-heading" style={{ '--leave-group-background': group.background }} aria-label={`${group.title} ${group.dateRange ? index ? 'end date' : 'start date' : `day ${index + 1}`}`}>
            {group.dateRange ? index ? 'End date' : 'Start date' : index + 1}
          </th>
        )))}</tr>
      </thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <th scope="row" className={row.headingClass}>{row.heading}</th>
        {orderedGroups.flatMap(group => {
          if (group.totals) return group.totals.map((item, index) => {
            const total = row.leaveTotals[item.id];
            return <td key={`total:${item.id}`} className="matrix-sum-val leave-total-cell" style={totalOffset(index)} title={total.eligible === false ? `${item.title}: not eligible` : item.title}><span data-ineligible={total.eligible === false || undefined}>{total.count ?? '—'}</span></td>;
          });
          const leave = row.leaveTotals[group.id];
          const ineligible = leave.eligible === false;
          if (group.dateRange) return [leave.start, leave.end].map((date, index) => (
            <td key={`${group.id}:${index}`} className="matrix-sum-val leave-allowance-date" data-ineligible={ineligible || undefined} title={ineligible ? 'Not eligible' : undefined}>{date || '—'}</td>
          ));
          return Array.from({ length: group.size }, (_, index) => {
            const day = leave.takenDates[index];
            const date = day ? new Date(`${day}T12:00:00Z`) : null;
            const allotted = leave.allowance != null && index < leave.allowance;
            const label = `${group.title}: ${date ? fullDate.format(date) + (ineligible ? ' (not eligible)' : '') : ineligible ? 'Not eligible' : allotted ? 'Not taken' : 'Not allotted or unknown'}`;
            return <td key={`${group.id}:${index}`} className="matrix-sum-val" data-ineligible={ineligible || undefined}>
              <span className="attendance-matrix-cell attendance-matrix-cell--static leave-slot-date" style={{ '--matrix-status-color': date ? 'var(--color-success)' : undefined }} data-closed={!date || undefined} title={label} aria-label={label}>
                {date ? <time dateTime={day}>{date.getUTCDate()}<small>{shortMonth.format(date)}</small></time> : '—'}
              </span>
            </td>;
          });
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
