import React, { useState } from 'react';
import { OutlinedField } from '../../components/ui/OutlinedField';
import { TenantPanel } from '../../components/ui/TenantPanel';
import { assignDepartmentRole } from '../../../shared/departmentRoles.mjs';
import { CompanyLeadershipEditor } from './CompanyLeadershipEditor';

const roles = ['Manager', 'Team leader'];

export function DepartmentLeadershipCards({ departments, onSave, disabled }) {
  const [selected, setSelected] = useState('');
  const [drafts, setDrafts] = useState({});
  const activeDepartments = departments.filter(record => record.name !== 'General' && !record.archived);
  const record = activeDepartments.find(department => department.name === selected) || activeDepartments[0];
  if (!record) return <TenantPanel title="Department leadership" subtitle="No active departments to assign leaders to." />;

  const savedRoles = {
    Manager: Object.entries(record.memberRoles || {}).find(([, role]) => role === 'Manager')?.[0] || '',
    'Team leader': record.head || '',
  };
  const baseline = JSON.stringify(savedRoles);
  const entry = drafts[record.name];
  const draft = entry?.baseline === baseline ? entry.roles : savedRoles;
  const save = () => {
    const { members: ignored, ...settings } = record;
    let next = { ...settings, head: '', memberRoles: Object.fromEntries(Object.entries(settings.memberRoles || {}).filter(([,role]) => !['Manager', 'Team leader'].includes(role))), leadershipCoverage: [] };
    if (draft.Manager) next = assignDepartmentRole(next, draft.Manager, 'Manager');
    if (draft['Team leader']) next = assignDepartmentRole(next, draft['Team leader'], 'Team leader');
    next.leadershipCoverage = (settings.leadershipCoverage || []).filter(row => next.memberRoles[row.person] === row.role && !['Manager', 'Team leader'].includes(next.memberRoles[row.cover]));
    onSave(next);
  };

  return <CompanyLeadershipEditor
    key={record.name}
    title="Department leadership"
    controls={<div className="department-leadership-select">
      <OutlinedField as="select" aria-label="Department" value={record.name} onChange={event => setSelected(event.target.value)}>
        {activeDepartments.map(department => <option key={department.name}>{department.name}</option>)}
      </OutlinedField>
    </div>}
    roles={roles}
    people={record.members.filter(person => person.department === record.name)}
    draft={draft}
    savedRoles={savedRoles}
    onChange={next => setDrafts(current => ({ ...current, [record.name]: { baseline, roles: next } }))}
    onSave={save}
    canEdit={!disabled}
    singleSave
  />;
}
