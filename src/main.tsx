import {createRoot} from 'react-dom/client';
import {initPWAInstallListener} from './hooks/usePWAInstall';
import App from './App.tsx';
import './index.css';

// Capture beforeinstallprompt immediately before React mounts async views (e.g. /seller login).
initPWAInstallListener();

createRoot(document.getElementById('root')!).render(<App />);
