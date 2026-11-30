export const COMPANY_ROLES = ['Owner', 'CEO', 'CTO', 'Manager', 'HR'];

export function companyLeadershipRoles(...assignments) {
  return [...new Set([...COMPANY_ROLES, ...assignments.flatMap(roles => Object.keys(roles || {}))])];
}

export function isCompanyRoleName(role) {
  return typeof role === 'string' && role === role.trim() && role.length <= 60
    && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} &'’./()\-]*$/u.test(role)
    && !Object.hasOwn(Object.prototype, role);
}
export function validateCompanyLeadership(value, people) {
  if (value === undefined) return '';
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Invalid company leadership.';
  for (const roles of [value.draft || {}, value.finalized?.roles || {}]) {
    if (!roles || typeof roles !== 'object' || Array.isArray(roles)) return 'Invalid leadership assignments.';
    const names = new Set();
    for (const [role, id] of Object.entries(roles)) {
      const key = role.toLowerCase();
      if (!isCompanyRoleName(role) || names.has(key) || COMPANY_ROLES.some(builtIn => builtIn !== role && builtIn.toLowerCase() === key)) return 'Use a unique leadership role name.';
      names.add(key);
      if (typeof id !== 'string' || (id && !people.some(person => (person.id || person.userid) === id && person.account_status !== 'disabled' && !['Inactive', 'disabled'].includes(person.status)))) return 'Choose an active company employee for each leadership role.';
    }
  }
  return '';
}
