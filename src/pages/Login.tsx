import { useState } from 'react';
import { setApiKey } from '../hooks/useStorage';

interface Props {
  onLogin: (key: string) => void;
}

export function LoginPage({ onLogin }: Props) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  function handleSubmit() {
    const trimmed = key.trim();
    if (!trimmed.startsWith('xai-')) {
      setError('xAI API keys start with "xai-". Get yours at console.x.ai');
      return;
    }
    setApiKey(trimmed);
    onLogin(trimmed);
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">LocAI<span className="logo-studio">Studio</span></div>
        <div className="login-tagline">Image & video generation via the xAI Aurora API</div>

        {error && <div className="error-banner">{error}</div>}

        <div className="field">
          <div className="field-label">xAI API Key</div>
          <input
            type="password"
            value={key}
            onChange={e => { setKey(e.target.value); setError(''); }}
            placeholder="xai-..."
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            autoFocus
          />
        </div>

        <button
          className="btn btn-primary btn-full"
          disabled={!key.trim()}
          onClick={handleSubmit}
        >
          Enter Studio →
        </button>

        <div className="login-hint">
          Your key is stored only in your browser cookie — never sent to any server except xAI directly.{' '}
          <a href="https://console.x.ai" target="_blank" rel="noreferrer">Get an API key →</a>
        </div>
      </div>
    </div>
  );
}

