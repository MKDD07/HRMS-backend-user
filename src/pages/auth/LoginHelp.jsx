import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { TenantPanel } from '../../components/ui/TenantPanel';

export function LoginHelp() {
  const [open, setOpen] = useState(false);

  return (
    <aside className="login-assistance" aria-label="Sign-in help" onKeyDown={event => {
      if (event.key === 'Escape' && open) setOpen(false);
    }}>
      <div id="login-assistance-panel" hidden={!open}>
        {open && (
          <TenantPanel title="Trouble signing in?" className="login-assistance-panel">
            <p>Use the work email or username your company gave you. If you need a password reset, ask your workspace administrator.</p>
          </TenantPanel>
        )}
      </div>
      <Button icon={CircleHelp} variant="outline" aria-expanded={open} aria-controls="login-assistance-panel" onClick={() => setOpen(value => !value)}>
        Need help?
      </Button>
    </aside>
  );
}
