import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import CandidateOfferPage from './pages/recruitment/CandidateOfferPage';
import {LoginLegalPage} from './pages/auth/LoginLegalPages';
import './index.css';
import './styles/global.scss';
import './styles/metricOverview.scss';

const pathname = window.location.pathname.replace(/\/$/, '');
let page = <App />;
if (pathname === '/offer') {
  page = <CandidateOfferPage />;
} else if (pathname === '/privacy-policy' || pathname === '/terms-of-service') {
  page = <LoginLegalPage pathname={pathname} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {page}
  </StrictMode>,
);
