import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

// StrictMode is intentionally omitted: its dev double-mount churns the WebGL
// context and re-runs the canvas setup, which is noisy with R3F.
createRoot(document.getElementById('root')!).render(<App />);
