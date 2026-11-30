import { CalendarDays, BriefcaseBusiness, ClipboardList, Users } from 'lucide-react';
import { TALENT_COLLECTIONS } from '../../../shared/talentModel.mjs';
import { OPERATIONS } from '../../../shared/operationsModel.mjs';
import { canUsePage } from '../../../shared/dashboardAccess.mjs';
import { companyRequest } from '../../lib/companyAuth';
import { operationsApi } from '../../lib/operationsApi';
import { talentApi } from '../../lib/talentApi';
import { hrmsApi } from '../../lib/api';

const employee = { key: 'employee_id', label: 'Employee', type: 'employee' };
const field = (key, label, type) => ({ key, label, type });
const coreReports = {
  attendance: { label: 'Attendance logs' },
  leave: { label: 'Leave calendar' },
  payroll: { label: 'Core payroll register', endpoint: '/get-salary', dateKey: 'period', month: true, idKey: 'payroll_id', fields: [employee, field('period', 'Pay period'), field('currency', 'Currency'), field('gross_minor', 'Gross', 'minor'), field('deductions_minor', 'Deductions', 'minor'), field('status', 'Status')] },
};

export function reportGroups(user) {
  const records = (list, configs, api) => list.map(id => ({ id, ...configs[id], api, dateKey: 'created_at' }));
  const availableOperations = Object.keys(OPERATIONS).filter(id => OPERATIONS[id].page !== 'appraisals' && canUsePage(user, OPERATIONS[id].page));
  return [
    { id: 'workforce', label: 'Time & leave', icon: CalendarDays, reports: ['attendance', 'leave'].map(id => ({ id, ...coreReports[id] })) },
    { id: 'operations', label: 'Operations', icon: ClipboardList, reports: [...(canUsePage(user, 'payroll') ? [{ id: 'payroll', ...coreReports.payroll }] : []), ...records(availableOperations, OPERATIONS, operationsApi)] },
    { id: 'hiring', label: 'Hiring & lifecycle', icon: Users, reports: records(['jobs', 'requisitions', 'candidates', 'interviews', 'offers', 'onboarding', 'offboarding'], TALENT_COLLECTIONS, talentApi) },
    { id: 'development', label: 'Goals, assets & learning', icon: BriefcaseBusiness, reports: records(['goals', 'assets', 'asset_issues', 'asset_lists', 'courses', 'enrollments'], TALENT_COLLECTIONS, talentApi) },
  ].filter(group => group.reports.length);
}

export async function loadReport(report, fields) {
  const references = [...new Set(fields.filter(item => item.type === 'reference').map(item => item.collection))];
  const [records, people, ...related] = await Promise.all([
    report.api ? report.api.list(report.id) : loadRegister(report),
    fields.some(item => item.type === 'employee') ? hrmsApi.getAllUsers({ liveOnly: true }).then(result => result.data) : [],
    ...references.map(id => report.api.list(id)),
  ]);
  return { records, people, references: Object.fromEntries(references.map((id, index) => [id, related[index]])) };
}

async function loadRegister(report) {
  const token = localStorage.getItem('pulse_hrms_token');
  const records = [];
  for (let offset = 0; ; offset += 200) {
    const batch = await companyRequest(`${report.endpoint}?offset=${offset}`, { token });
    records.push(...batch);
    if (batch.length < 200) return records;
    if (offset && batch[0][report.idKey] === records[0][report.idKey]) throw new Error('The connected API does not support report pagination.');
  }
}
