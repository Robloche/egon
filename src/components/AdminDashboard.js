/* @flow */

import './AdminDashboard.scss';
import * as React from 'react';
import SeoHead from './SeoHead';

type Submission = {
  id: number,
  created_at: string,
  brand_name: string,
  email: string,
  pptx_url: ?string,
  status: 'pending' | 'completed' | 'failed',
  internal_report: ?string,
  error_message: ?string,
};

const STATUS_CONFIG = {
  completed: { label: 'Terminé' },
  failed: { label: 'Échec' },
  pending: { label: 'En cours' },
};

const UNAUTHORIZED = 401;
const COPIED_FEEDBACK_MS = 1500;

const renderStatusIcon = (status: 'pending' | 'completed' | 'failed'): React.Node => {
  if (status === 'pending') {
    return (
      <svg aria-hidden='true' className='admin-dashboard__status-svg' viewBox='0 0 16 16'>
        <circle cx='8' cy='8' fill='none' r='5.5' stroke='currentColor' strokeWidth='1.5' />
        <path d='M8 5v3.5l2.2 1.3' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.5' />
      </svg>
    );
  }

  if (status === 'failed') {
    return (
      <svg aria-hidden='true' className='admin-dashboard__status-svg' viewBox='0 0 16 16'>
        <circle cx='8' cy='8' fill='none' r='5.5' stroke='currentColor' strokeWidth='1.5' />
        <path d='M6 6l4 4M10 6l-4 4' fill='none' stroke='currentColor' strokeLinecap='round' strokeWidth='1.5' />
      </svg>
    );
  }

  return (
    <svg aria-hidden='true' className='admin-dashboard__status-svg' viewBox='0 0 16 16'>
      <circle cx='8' cy='8' fill='none' r='5.5' stroke='currentColor' strokeWidth='1.5' />
      <path d='M5.2 8l1.8 1.8 3.8-4' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.5' />
    </svg>
  );
};

const formatDate = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

// eslint-disable-next-line max-lines-per-function
const AdminDashboard = (): React.Node => {
  const [authenticated, setAuthenticated] = React.useState<?boolean>(null);
  const [submissions, setSubmissions] = React.useState<Array<Submission>>([]);
  const [error, setError] = React.useState<?string>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [copiedEmail, setCopiedEmail] = React.useState<?string>(null);

  const fetchSubmissions = React.useCallback(async (): Promise<void> => {
    setError(null);
    try {
      const response = await fetch('/cgi-bin/admin.py', {
        credentials: 'same-origin',
        method: 'GET',
      });
      if (response.status === UNAUTHORIZED) {
        setAuthenticated(false);
        return;
      }
      const result = await response.json().catch(() => {
        return {};
      });
      if (!response.ok) throw new Error(result.error || 'Impossible de charger les données.');
      if (!Array.isArray(result.submissions)) {
        throw new Error('Dashboard indisponible.');
      }
      setSubmissions(result.submissions);
      setAuthenticated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      setAuthenticated(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const handleLogin = React.useCallback(
    async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (isSubmitting) return;
      setError(null);
      setIsSubmitting(true);

      const formElement = event.currentTarget;
      const rawFormData = new FormData(formElement);

      try {
        const response = await fetch('/cgi-bin/admin.py', {
          body: JSON.stringify({
            password: String(rawFormData.get('password') || ''),
            username: String(rawFormData.get('username') || ''),
          }),
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        });
        const result = await response.json().catch(() => {
          return {};
        });
        if (!response.ok) throw new Error(result.error || 'Identifiants incorrects.');
        if (result.authenticated !== true) {
          throw new Error('Dashboard indisponible.');
        }
        formElement.reset();
        await fetchSubmissions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [fetchSubmissions, isSubmitting],
  );

  const handleLogout = React.useCallback(async (): Promise<void> => {
    setError(null);
    try {
      await fetch('/cgi-bin/admin.py', {
        body: JSON.stringify({ action: 'logout' }),
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
    } finally {
      setAuthenticated(false);
      setSubmissions([]);
    }
  }, []);

  const handleCopyEmail = React.useCallback(async (event: SyntheticMouseEvent<HTMLButtonElement>): Promise<void> => {
    const email = event.currentTarget.dataset.email || '';
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(email);
      } else {
        const input = document.createElement('textarea');
        const { body } = document;
        input.value = email;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        if (body) {
          body.appendChild(input);
          input.select();
          document.execCommand('copy');
          body.removeChild(input);
        }
      }
      setCopiedEmail(email);
      window.setTimeout(() => setCopiedEmail(null), COPIED_FEEDBACK_MS);
    } catch (err) {
      setError('Impossible de copier cette adresse e-mail.');
    }
  }, []);

  if (authenticated === null) {
    return (
      <div className='page page-admin-dashboard'>
        <SeoHead path='/bo-admin-dashboard' title='Brand Flash Dashboard' />
        <main className='admin-dashboard__loading'>Chargement...</main>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className='page page-admin-dashboard'>
        <SeoHead path='/bo-admin-dashboard' title='Brand Flash Dashboard' />
        <main className='admin-dashboard__login'>
          <form className='admin-dashboard__login-form' onSubmit={handleLogin}>
            <h1>Brand Flash Dashboard</h1>
            <label htmlFor='admin-username'>Nom d&apos;utilisateur</label>
            <input autoComplete='username' id='admin-username' name='username' required type='text' />
            <label htmlFor='admin-password'>Mot de passe</label>
            <input autoComplete='current-password' id='admin-password' name='password' required type='password' />
            {error ? (
              <p className='admin-dashboard__error' role='alert'>
                {error}
              </p>
            ) : null}
            <button className='outlined-button' disabled={isSubmitting} type='submit'>
              {isSubmitting ? 'Connexion...' : 'Se connecter'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className='page page-admin-dashboard'>
      <SeoHead path='/bo-admin-dashboard' title='Brand Flash Dashboard' />
      <main className='admin-dashboard__content'>
        <header className='admin-dashboard__header'>
          <h1>Brand Flash Dashboard</h1>
          <button className='outlined-button' onClick={handleLogout} type='button'>
            Déconnexion
          </button>
        </header>
        {error ? (
          <p className='admin-dashboard__error' role='alert'>
            {error}
          </p>
        ) : null}
        <div className='admin-dashboard__table-wrapper'>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Créé le</th>
                <th>Marque</th>
                <th>E-mail</th>
                <th>PPTX</th>
                <th>Statut</th>
                <th>Erreur</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((submission) => {
                const status = STATUS_CONFIG[submission.status] || STATUS_CONFIG.failed;
                return (
                  <tr key={submission.id}>
                    <td>{submission.id}</td>
                    <td>{formatDate(submission.created_at)}</td>
                    <td>{submission.brand_name}</td>
                    <td>
                      <div className='admin-dashboard__email'>
                        <button
                          aria-label={`Copier l'adresse e-mail ${submission.email}`}
                          className='admin-dashboard__copy-button'
                          data-email={submission.email}
                          data-tooltip={copiedEmail === submission.email ? 'Adresse copiée' : 'Copier l’adresse e-mail'}
                          onClick={handleCopyEmail}
                          type='button'
                        >
                          {copiedEmail === submission.email ? (
                            <svg aria-hidden='true' className='admin-dashboard__copy-icon' viewBox='0 0 16 16'>
                              <path d='M3 8l3 3 7-7' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.8' />
                            </svg>
                          ) : (
                            <svg aria-hidden='true' className='admin-dashboard__copy-icon' viewBox='0 0 16 16'>
                              <rect fill='none' height='8' rx='1' stroke='currentColor' strokeWidth='1.3' width='8' x='5' y='5' />
                              <path d='M11 3H4a1 1 0 00-1 1v7' fill='none' stroke='currentColor' strokeLinecap='round' strokeWidth='1.3' />
                            </svg>
                          )}
                        </button>
                        <span>{submission.email}</span>
                      </div>
                    </td>
                    <td>
                      {submission.pptx_url ? (
                        <a href={submission.pptx_url} rel='noopener noreferrer' target='_blank'>
                          Télécharger
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className={`admin-dashboard__status status-${submission.status in STATUS_CONFIG ? submission.status : 'failed'}`}>
                        <span aria-hidden='true' className='admin-dashboard__status-icon'>
                          {renderStatusIcon(submission.status in STATUS_CONFIG ? submission.status : 'failed')}
                        </span>
                        {status.label}
                      </span>
                    </td>
                    <td>
                      {submission.error_message ? (
                        <span
                          className='admin-dashboard__error-value'
                          data-tooltip={submission.error_message}
                          tabIndex='0'
                        >
                          {submission.error_message}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
