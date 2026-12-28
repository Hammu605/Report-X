import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerWebLabApi } from './lib/webLabApi';
import App from './App';
import './index.css';

// Register browser SQLite (IndexedDB + sql.js) & Firebase Auth popup implementation before App mounts
registerWebLabApi();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
