import React, { useId, useState } from 'react';
import { Check, Pencil, Plus, Save, UserCheck, X } from 'lucide-react';
import { COMPANY_ROLES, companyLeadershipRoles, isCompanyRoleName } from '../../../shared/companyLeadership.mjs';
import { EmployeeDirectory } from '../../components/employees/EmployeeDirectory';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { OutlinedField } from '../../components/ui/OutlinedField';
import { TenantPanel } from '../../components/ui/TenantPanel';
const nameOf = person => person?.name || [person?.first_name, person?.last_name].filter(Boolean).join(' ') || 'Not assigned';

export function CompanyLeadershipEditor({ people, draft, finalized, onChange, onSave, saving, canEdit, title = 'Company leadership', savedRoles = finalized?.roles, roles = companyLeadershipRoles(savedRoles, draft), singleSave, controls }) {
  const [selectedRole, setSelectedRole] = useState(roles[0]);
  const [editing, setEditing] = useState(false);
  const [confirmEdit, setConfirmEdit] = useState(false);
  const [addingRole, setAddingRole] = useState(false);
  const [roleName, setRoleName] = useState('');
  const roleFormId = useId();
  const newRole = roleName.trim();
  const duplicateRole = roles.some(role => role.toLowerCase() === newRole.toLowerCase());
  const validRole = isCompanyRoleName(newRole) && !duplicateRole;
  const roleChanged = role => (draft[role] || '') !== (savedRoles?.[role] || '')
    || (!singleSave && !COMPANY_ROLES.includes(role) && Object.hasOwn(draft, role) !== Object.hasOwn(savedRoles || {}, role));
  const changed = roles.some(roleChanged);
  const showCompanyActions = !singleSave && canEdit;
  const showAssignmentControls = canEdit && (singleSave || editing);
  const canAssign = showAssignmentControls && !saving;
  function assign(role, id) {
    if (!canAssign) return;
    if (singleSave && id && roles.some(otherRole => otherRole !== role && draft[otherRole] === id)) return;
    onChange({ ...draft, [role]: id });
  }
  return <div className="workspace-grid company-leadership-workspace">
    <TenantPanel className="company-leadership-main" title={title} subtitle={(singleSave || editing) ? 'Choose a person from the directory or drag them onto a role.' : undefined} controls={(controls || showCompanyActions) && <>
      {controls}
      {showCompanyActions && <>
        <Button size="sm" variant="outline" icon={Pencil} iconOnly disabled={saving || editing} aria-label="Edit assignments" title="Edit assignments" onClick={() => setConfirmEdit(true)} />
        <Button size="sm" variant="outline" icon={Plus} iconOnly disabled={!canAssign} aria-label="Add leadership role" title="Add leadership role" onClick={() => { setRoleName(''); setAddingRole(true); }} />
        <Button size="sm" variant="outline" icon={Save} disabled={!canAssign} onClick={() => onSave(false)}>Save draft</Button>
        <Button size="sm" variant="colored" icon={Check} disabled={!canAssign || (!changed && Boolean(finalized))} onClick={async () => { if (await onSave(true)) setEditing(false); }}>Publish assignments</Button>
      </>}
    </>}>
      {(changed || singleSave || !finalized) && <div className="company-leadership-status"><span>{changed ? 'Draft changes' : singleSave ? 'Saved' : 'Not active'}</span></div>}
      <div className="company-role-tiles">{roles.map(role => {
        const person = people.find(person => person.id === draft[role]);
        const pending = roleChanged(role);
        const isLive = !singleSave && !pending && Boolean(savedRoles?.[role]);
        return <div className={'company-role-tile' + (showAssignmentControls && selectedRole === role ? ' is-active' : '') + (isLive ? ' company-role-tile--live' : '')} key={role} onDragOver={event => { if (canAssign && event.dataTransfer.types.includes('application/hrms-company-person')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }} onDrop={event => { event.preventDefault(); if (!canAssign) return; const id = event.dataTransfer.getData('application/hrms-company-person'); if (!people.some(person => person.id === id && person.account_status !== 'disabled' && !['Inactive', 'disabled'].includes(person.status))) return; setSelectedRole(role); assign(role, id); }}>
          <button type="button" disabled={!canAssign} aria-pressed={selectedRole === role} onClick={() => setSelectedRole(role)}><span className="company-role-label">{role}<small className={isLive ? 'sr-only' : undefined}>{pending ? 'Draft' : savedRoles?.[role] ? (singleSave ? 'Assigned' : 'Active') : 'Unassigned'}</small></span>{person ? <Avatar size="md" name={nameOf(person)} src={person.profile_pic_url}/> : <span className="company-role-placeholder"><UserCheck size={22}/></span>}<span className="company-role-person"><strong>{nameOf(person)}</strong><small>{person?.designation || 'Select someone to assign this role'}</small></span></button>
          {showAssignmentControls && person && <Button size="sm" variant="outline" iconOnly icon={X} disabled={!canAssign} aria-label={'Clear ' + role + ' draft assignment'} onClick={() => assign(role, '')}/>}
        </div>;
      })}</div>
      {singleSave && <div className="tenant-panel-footer"><Button variant="outline" icon={Save} disabled={!canEdit || saving || !changed} onClick={() => onSave()}>Save leaders</Button></div>}
    </TenantPanel>
    <Modal isOpen={addingRole} onClose={() => setAddingRole(false)} title="Add leadership role" size="sm" className="modal--borderless modal--balanced-actions" groupContent footer={<>
      <Button size="sm" variant="outline" onClick={() => setAddingRole(false)}>Cancel</Button>
      <Button size="sm" type="submit" form={roleFormId} disabled={!canAssign || !validRole}>Add role</Button>
    </>}>
      <form id={roleFormId} onSubmit={event => {
        event.preventDefault();
        if (!canAssign || !validRole) return;
        assign(newRole, '');
        setSelectedRole(newRole);
        setAddingRole(false);
      }}>
        <OutlinedField label="Role name" value={roleName} onChange={event => setRoleName(event.target.value)} maxLength={60} placeholder="e.g. Finance lead" autoFocus error={newRole && !validRole ? (duplicateRole ? 'This role already exists.' : 'Enter a role name using letters, numbers, or common punctuation.') : undefined} />
      </form>
    </Modal>
    <ConfirmDialog
      isOpen={confirmEdit}
      title="Edit leadership assignments?"
      message="Your current assignments stay in place until you publish your changes."
      confirmLabel="Edit assignments"
      confirmDisabled={!canEdit || saving}
      onCancel={() => setConfirmEdit(false)}
      onConfirm={() => { setEditing(true); setConfirmEdit(false); }}
    />
    {canEdit && <aside className="company-leadership-picker">{(singleSave || editing) && <div className="company-leadership-picker-label"><small>Assigning</small><strong>{selectedRole}</strong><span>Select a person or drag them onto a role</span></div>}<EmployeeDirectory employees={people.filter(person => (!singleSave || !roles.some(role => role !== selectedRole && draft[role] === person.id)) && person.account_status !== 'disabled' && !['Inactive', 'disabled'].includes(person.status))} variant="list" pageSize={7} selectedId={draft[selectedRole]} getCardProps={person => ({ draggable: canAssign, onDragStart: event => { if (!canAssign) { event.preventDefault(); return; } event.dataTransfer.setData('application/hrms-company-person', person.id); event.dataTransfer.effectAllowed = 'copy'; } })} onSelect={canAssign ? person => assign(selectedRole, person.id) : undefined} /></aside>}
  </div>;
}
