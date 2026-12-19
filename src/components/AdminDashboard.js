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
  completed: { icon: '✓', label: 'Terminé' },
  failed: { icon: '×', label: 'Échec' },
  pending: { icon: '◷', label: 'En cours' },
};

const UNAUTHORIZED = 401;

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
        throw new Error("Le service d'administration est indisponible.");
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
          throw new Error("Le service d'administration est indisponible.");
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

  if (authenticated === null) {
    return (
      <div className='page page-admin-dashboard'>
        <SeoHead path='/bo-admin-dashboard' title='Administration' />
        <main className='admin-dashboard__loading'>Chargement...</main>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className='page page-admin-dashboard'>
        <SeoHead path='/bo-admin-dashboard' title='Administration' />
        <main className='admin-dashboard__login'>
          <form className='admin-dashboard__login-form' onSubmit={handleLogin}>
            <h1>Administration</h1>
            <label htmlFor='admin-username'>Nom d&apos;utilisateur</label>
            <input autoComplete='username' id='admin-username' name='username' required type='text' />
            <label htmlFor='admin-password'>Mot de passe</label>
            <input autoComplete='current-password' id='admin-password' name='password' required type='password' />
            {error ? <p className='admin-dashboard__error' role='alert'>{error}</p> : null}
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
      <SeoHead path='/bo-admin-dashboard' title='Administration' />
      <main className='admin-dashboard__content'>
        <header className='admin-dashboard__header'>
          <h1>Administration</h1>
          <button className='outlined-button' onClick={handleLogout} type='button'>Déconnexion</button>
        </header>
        {error ? <p className='admin-dashboard__error' role='alert'>{error}</p> : null}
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
                    <td>{submission.email}</td>
                    <td>
                      {submission.pptx_url ? (
                        <a href={submission.pptx_url} rel='noopener noreferrer' target='_blank'>Télécharger</a>
                      ) : '—'}
                    </td>
                    <td>
                      <span className={`admin-dashboard__status status-${submission.status in STATUS_CONFIG ? submission.status : 'failed'}`}>
                        <span aria-hidden='true' className='admin-dashboard__status-icon'>{status.icon}</span>
                        {status.label}
                      </span>
                    </td>
                    <td>{submission.error_message || '—'}</td>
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
