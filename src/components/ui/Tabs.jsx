import { Button } from './Button';
import React from 'react';
import './ViewTabs.scss';

export function Tabs({
  tabs, // Array of { id, label, count?, icon? }
  activeTab,
  onChange,
  fullWidth = false,
  className = ''
}) {
  return (
    <div
      role="tablist"
      className={`tabs view-tabs view-tabs--default${fullWidth ? ' view-tabs--full' : ''} ${className}`.trim()}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <Button key={tab.id} type="button" size="sm" role="tab" aria-selected={isActive} className="view-tabs__button" icon={Icon} onClick={() => onChange(tab.id)} variant="fadeout" wrapContent={false}>
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="view-tabs__count">
                {tab.count}
              </span>
            )}
          </Button>
        );
      })}
    </div>
  );
}
