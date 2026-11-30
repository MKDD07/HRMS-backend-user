import React,{useEffect,useRef,useState} from 'react';
import { Sparkles, Play, Pause, X, Building2, Users, FileText, ChevronDown } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { companyRequest } from '../../lib/companyAuth';
import { documentVaultApi } from '../../lib/documentVaultApi';
import { POLICY_SECTIONS, COMPANY_POLICY_FIELDS } from '../../../shared/companyPolicyProfile.mjs';
import './CompanyPolicyGenerator.scss';

const companyFacts = ['legal_name', 'industry', 'country', 'employee_count'];
export function CompanyPolicyGenerator({open,setOpen,onSaved,onCategories,onDepartments,onJob}){
 const [job,setJob]=useState(null),[busy,setBusy]=useState(false),[phase,setPhase]=useState(''),[error,setError]=useState(null),[refreshError,setRefreshError]=useState(false);
 const drawer=useRef(null),[departments,setDepartments]=useState([]),[selectedDepartments,setSelectedDepartments]=useState([]),[profile,setProfile]=useState(null);
 const live=useRef(true),seen=useRef(new Set());
 const working=busy||['queued','generating','waiting','saving'].includes(job?.runState);
 useEffect(()=>{onJob?.(job);},[job]);
 const call=(path,body)=>companyRequest('/documents/assistant/'+path,{token:localStorage.getItem('pulse_hrms_token'),...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 const apply=value=>{if(live.current){setJob(value);if(value){setSelectedDepartments(value.departments||[]);setPhase(value.phase||'');}onCategories?.(value?.items.map(item=>item.category)||[]);}};
 useEffect(()=>{live.current=true;call('policy-departments').then(value=>{if(live.current){setDepartments(value);onDepartments?.(value);}}).catch(()=>{});call('company-profile').then(value=>{if(live.current)setProfile(value);}).catch(()=>{});void loadJob();return()=>{live.current=false;};},[]);
 useEffect(()=>{if(open&&!drawer.current.open)drawer.current.showModal();else if(!open&&drawer.current.open)drawer.current.close();},[open]);
 async function loadJob() {
  try {
   apply(await call('policy-job'));
   if (live.current) setRefreshError(false);
  } catch {
   if (live.current) setRefreshError(true);
  }
 }
 async function plan(){setBusy(true);setError(null);setPhase('Planning relevant documents');try{const value=await call('policy-plan',{replace:!!job,departments:selectedDepartments});apply(value);}catch(err){if(live.current)setError(err);}finally{if(live.current){setBusy(false);setPhase('');}}}
 useEffect(()=>{if(!['queued','generating','waiting','saving'].includes(job?.runState))return;const timer=setInterval(loadJob,5000);return()=>clearInterval(timer);},[job?.runState]);
 useEffect(()=>{const ids=job?.items.filter(item=>item.savedId&&!seen.current.has(item.savedId)).map(item=>item.savedId)||[];if(!ids.length)return;documentVaultApi.policies().then(result=>{if(!live.current)return;for(const record of result.data||[]){if(ids.includes(record.id)){seen.current.add(record.id);onSaved?.(record);}}window.dispatchEvent(new Event('aster-vault-saved'));}).catch(()=>{});},[job]);
 async function run(){setBusy(true);setError('');try{apply(await call('policy-run',{jobId:job.id}));}catch(err){if(live.current){setError(err);if(err.status===409)await loadJob();}}finally{if(live.current)setBusy(false);}}
 async function stop(){setBusy(true);setError('');try{apply(await call('policy-pause',{jobId:job.id}));}catch(err){if(live.current)setError(err);}finally{if(live.current)setBusy(false);}}
 const saved = job?.items.filter(item => item.savedId).length ?? 0;
 const remaining = job ? job.items.length - saved : 0;
 const retryScheduled = !error && job?.runState === 'waiting';
 const requestFailure = error?.status === 409 ? 'The plan changed. Check the refreshed plan before trying again.'
  : error?.status === 400 && /company policy profile/i.test(error.message) ? 'Complete the company policy profile in Settings before creating a plan.'
  : error?.status === 401 ? 'Your session expired. Sign in again to continue.'
  : error?.status === 403 ? 'Your account cannot perform this action.'
  : error?.status === 502 && /routed to the wrong service/i.test(error.message) ? 'The policy API deployment needs attention.'
  : error?.status === 429 ? 'Too many requests. Wait a minute and try again.'
  : 'The policy service could not complete the request. Try again.';
 const errorCode = error?.status ? 'POL-' + error.status : error ? 'POL-101' : refreshError ? 'POL-102' : retryScheduled ? 'POL-202' : 'POL-201';

 return (
  <dialog ref={drawer} className={`company-policy-drawer ${working ? 'is-generating' : ''}`} aria-busy={working}
   aria-labelledby="company-policy-drawer-title" onCancel={event => { event.preventDefault(); setOpen(false); }}
   onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
   <header>
    <div>
     <h2 id="company-policy-drawer-title"><Sparkles size={18} aria-hidden="true" />Company policy builder</h2>
     <p>Generate drafts for HR review.</p>
    </div>
    <Button iconOnly icon={X} variant="fadeout" title="Close policy builder" aria-label="Close policy builder" onClick={() => setOpen(false)} />
   </header>
   <div className="company-policy-drawer-body">
    <section className="card policy-builder-card">
     <h3><Users size={16} aria-hidden="true" /> Department scope</h3>
     <div className="company-policy-departments" role="group" aria-label="Department scope">
      <Button size="sm" variant={!selectedDepartments.length ? 'colored' : 'outline'}
       aria-pressed={!selectedDepartments.length} disabled={working} onClick={() => setSelectedDepartments([])}>All departments</Button>
      {departments.map(name => {
       const selected = selectedDepartments.includes(name);
       return <Button key={name} size="sm" variant={selected ? 'colored' : 'fadeout'}
        aria-pressed={selected} disabled={working} onClick={() => setSelectedDepartments(current =>
         selected ? current.filter(value => value !== name) : [...current, name]
        )}>{name}</Button>;
      })}
     </div>
     <details>
      <summary><span><Building2 size={16} aria-hidden="true" /> Company profile</span><ChevronDown size={15} aria-hidden="true" /></summary>
      <dl className="policy-builder-profile">
       {companyFacts.map(key => {
        const [, label] = COMPANY_POLICY_FIELDS.find(([field]) => field === key);
        return <div key={key}><dt>{label}</dt><dd>{profile?.[key] || 'Not provided'}</dd></div>;
       })}
      </dl>
      <dl className="policy-builder-profile policy-builder-profile--details">
       {COMPANY_POLICY_FIELDS.filter(([key, , , required]) => !companyFacts.includes(key) && (required || profile?.[key])).map(([key, label]) =>
        <div key={key}><dt>{label}</dt><dd>{profile?.[key] || 'Not provided'}</dd></div>)}
      </dl>
      <small className="policy-builder-profile-settings">Edit in Settings &rsaquo; Company policy profile.</small>
     </details>
    </section>
    {phase && !error && !job?.lastError && <p className="policy-builder-phase" role="status">{phase}</p>}
    {job && <section className="card policy-builder-card">
     <div className="policy-builder-plan-header"><h3><FileText size={16} aria-hidden="true" /> Document plan</h3><small>{saved} of {job.items.length} saved</small></div>
     {job.items.length > 0 && <progress aria-label="Drafts saved" value={saved} max={job.items.length} />}
     <details>
      <summary><span>View planned drafts</span><ChevronDown size={15} aria-hidden="true" /></summary>
      <small>Plan scope: {job.departments?.length ? job.departments.join(', ') : 'All departments'}</small>
      <ol>{job.items.map(item => <li key={item.id}>
      <strong>{item.title}</strong>
      <small>{item.category} &middot; {item.savedId ? 'Draft saved' : `${item.sections.length} of ${POLICY_SECTIONS.length} sections`}</small>
      <p>{item.purpose}</p>
      </li>)}</ol>
     </details>
    </section>}
   </div>
   {(error || refreshError || job?.lastError) && <div className="policy-builder-error" role={retryScheduled ? 'status' : 'alert'}>
    <span>{retryScheduled ? 'Draft generation will retry automatically.' : error ? requestFailure : refreshError ? 'Could not refresh plan status.' : 'Draft generation stopped. Select Generate / resume to try again.'}</span>
    <code aria-label={'Error code ' + errorCode}>Error {errorCode}</code>
   </div>}
   <footer>
    <Button variant={job ? 'outline' : 'colored'} disabled={working} onClick={() => {
     if (remaining && !window.confirm('Replace the unfinished plan? Saved drafts are retained.')) return;
     plan();
    }}>{job ? 'Create new plan' : 'Create plan'}</Button>
    {job && (working
     ? <Button icon={Pause} variant="outline" onClick={stop}>Pause</Button>
     : <Button icon={Play} variant="colored" disabled={!remaining} onClick={run}>Generate / resume</Button>)}
   </footer>
  </dialog>
 );
}
