import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import './OutlinedField.scss';

export function OutlinedField({ as: Control = 'input', id, label, error, icon: Icon, children, ...props }) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [props['aria-describedby'], errorId].filter(Boolean).join(' ') || undefined;
  const isSelect = Control === 'select';

  return <div className="outlined-field">
    {label && <label htmlFor={controlId}>{label}</label>}
    <div className={`outlined-field__control${Icon ? ' outlined-field__control--with-icon' : ''}`}>
      {Icon && <Icon className="outlined-field__leading" size={16} aria-hidden="true" />}
      <Control {...props} id={controlId} aria-describedby={describedBy} aria-invalid={error ? true : props['aria-invalid']}>{children}</Control>
      {isSelect && <ChevronDown size={16} aria-hidden="true" />}
    </div>
    {error && <p id={errorId}>{error}</p>}
  </div>;
}
