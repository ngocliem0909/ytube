import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const isSilentOAuthFrame =
  typeof window !== 'undefined' &&
  window.self !== window.top &&
  (window.location.hash.includes('access_token=') || window.location.hash.includes('error='));

if (isSilentOAuthFrame) {
  try {
    window.parent.postMessage(
      { type: 'ytube_silent_oauth', hash: window.location.hash },
      window.location.origin
    );
  } catch {
    // ignore cross-origin postMessage errors
  }
} else {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
