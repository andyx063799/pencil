import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { PERF_MARKS, perfMark } from './core/perf/marks';

perfMark(PERF_MARKS.bootstrapStart);
createRoot(document.getElementById('root')!).render(<App />);
