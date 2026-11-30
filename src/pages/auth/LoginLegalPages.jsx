import { ArrowLeft } from 'lucide-react';
import { COMPANY_API } from '../../lib/companyAuth';
import './LoginPage.scss';

const documents = {
  '/privacy-policy': {
    title: 'Privacy Policy',
    intro: 'How NextHR handles information in your company workspace.',
    sections: [
      ['Information in NextHR', 'Your company may use NextHR to manage employee profiles, attendance, leave, payroll, recruitment and workplace documents. The information available to you depends on the features your company uses and the access it assigns to your account.'],
      ['How information is used', 'Workspace information supports sign-in, access controls and the HR processes your company manages in NextHR. Your company determines which records it enters and who can access them.'],
      ['Access and retention', 'Ask your company administrator about who can access your records and how long your company keeps them. If you believe your account or records have been accessed improperly, report it to your company administrator.'],
      ['Questions about your data', 'Contact your company administrator to ask about your personal information or request a correction. Your company can direct your request to the appropriate privacy contact.'],
    ],
  },
  '/terms-of-service': {
    title: 'Terms and Conditions',
    intro: 'Guidelines for using your company’s NextHR workspace.',
    sections: [
      ['Workspace access', 'Use NextHR only through an account issued or authorized by your company. Your company manages your permissions and may change or remove access when your role or employment changes.'],
      ['Account responsibilities', 'Keep your credentials private and report suspected misuse to your company administrator. Enter accurate information and handle employee records and documents according to your company’s policies.'],
      ['Acceptable use', 'Access records only for authorized work. Do not attempt to bypass permissions, access another company’s workspace, upload harmful content or interfere with the service.'],
      ['Company terms and support', 'Your company may have a separate agreement governing its use of NextHR. Contact your company administrator for help with workspace access, company policies or questions about that agreement.'],
    ],
  },
};

function companyQuery() {
  const company = new URLSearchParams(window.location.search).get('company');
  return company ? '?' + new URLSearchParams({ company }) : '';
}

export function LoginBrand({ href = '/' }) {
  return (
    <a className="login-brand" href={href}>
      <img src={COMPANY_API + '/branding/default/logo'} alt="NextHR" />
    </a>
  );
}

export function LoginFooter() {
  const query = companyQuery();
  return (
    <footer className="login-footer">
      <span>© NextHR</span>
      <nav aria-label="Legal">
        <a href={'/privacy-policy' + query}>Privacy Policy</a>
        <a href={'/terms-of-service' + query}>Terms and Conditions</a>
      </nav>
    </footer>
  );
}

export function LoginLegalPage({ pathname }) {
  const document = documents[pathname];
  const loginUrl = '/' + companyQuery();
  return (
    <div className="company-login login-legal">
      <header className="login-header">
        <LoginBrand href={loginUrl} />
        <a className="login-legal-back" href={loginUrl}>
          <ArrowLeft size={18} aria-hidden="true" />
          Back to sign in
        </a>
      </header>
      <main className="card login-legal-content" aria-labelledby="legal-title">
        <header className="card-head">
          <div>
            <h1 id="legal-title">{document.title}</h1>
            <p>{document.intro}</p>
          </div>
        </header>
        <div className="login-legal-sections">
          {document.sections.map(([heading, body]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{body}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
