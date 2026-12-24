import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CustomerDisplayView } from './components/CustomerDisplayView.tsx';
import './index.css';

const params = new URLSearchParams(window.location.search);
const displayParam = params.get('customer_display');
const parsedBranchId = displayParam ? Number(displayParam) : NaN;
const isCustomerDisplayMode = Number.isInteger(parsedBranchId) && parsedBranchId > 0;

createRoot(document.getElementById('root')!).render(
  isCustomerDisplayMode ? (
    <CustomerDisplayView branchId={parsedBranchId} standalone />
  ) : (
    <App />
  ),
);
