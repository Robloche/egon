/* @flow */

import './AdminDashboard.scss';
import * as React from 'react';
import SeoHead from './SeoHead';

type Submission = {
  id: number,
  created_at: string,
  answer_deadline?: string,
  brand_name: string,
  email: string,
  first_name: ?string,
  instagram_url: ?string,
  job_title: ?string,
  last_name: ?string,
  model?: string,
  pptx_url: ?string,
  status: 'pending' | 'completed' | 'failed' | 'sent',
  error_message: ?string,
  website_url: ?string,
};

const STATUS_CONFIG = {
  completed: true,
  failed: true,
  pending: true,
  sent: true,
};

const getStatusLabel = (status: 'pending' | 'completed' | 'failed' | 'sent'): string => {
  if (status === 'completed') return 'Terminé';
  if (status === 'failed') return 'Échec';
  if (status === 'sent') return 'Envoyé';
  return 'En cours';
};

const getStatusTooltip = (status: 'pending' | 'completed' | 'failed' | 'sent', errorMessage: ?string): string => {
  if (status !== 'failed') return getStatusLabel(status);
  return `Échec\n\n${errorMessage || 'Erreur inconnue'}`;
};

const renderPaperPlane = (className: string, crossed: boolean = false): React.Node => (
  <svg aria-hidden='true' className={className} viewBox='0 0 16 16'>
    <path d='M2 2.5l12 5.5-12 5.5 2.7-4.6 7.1-1.1-7.1-1.1L2 2.5z' fill='currentColor' stroke='currentColor' strokeLinejoin='round' strokeWidth='0.5' />
    {crossed ? <path d='M11.5 0.5l4 4M15.5 0.5l-4 4' fill='none' stroke='currentColor' strokeLinecap='round' strokeWidth='1.8' /> : null}
  </svg>
);

const getGlobalModelButtonLabel = (isSavingModel: boolean, modelSavedFeedback: boolean): string => {
  if (isSavingModel) return 'Enregistrement...';
  if (modelSavedFeedback) return 'Enregistré ✓';
  return 'Appliquer';
};

const UNAUTHORIZED = 401;
const COPIED_FEEDBACK_MS = 1_500;
const PENDING_POLL_MS = 30_000;
const REMAINING_TIME_POLL_MS = 60_000;
const SECOND_MS = 1_000;
const HOUR_MS = 3_600_000;
const NO_VALUE = '—';

const formatRemainingTime = (answerDeadline: ?string, now: number): ?{ label: string, overdue: boolean } => {
  if (!answerDeadline) return null;
  const deadlineDate = new Date(answerDeadline);
  if (Number.isNaN(deadlineDate.getTime())) return null;

  const remainingMs = deadlineDate.getTime() - now;
  if (remainingMs < 0) {
    const absoluteRemainingMs = Math.abs(remainingMs);
    const roundedHours = absoluteRemainingMs < HOUR_MS ? 1 : Math.round(absoluteRemainingMs / HOUR_MS);
    return {
      label: `${roundedHours}h`,
      overdue: true,
    };
  }

  const roundedHours = Math.round(remainingMs / HOUR_MS);
  return {
    label: roundedHours === 0 ? '<1h' : `${roundedHours}h`,
    overdue: false,
  };
};

const renderStatusIcon = (status: 'pending' | 'completed' | 'failed' | 'sent'): React.Node => {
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

  if (status === 'sent') {
    return renderPaperPlane('admin-dashboard__status-svg');
  }

  return (
    <svg aria-hidden='true' className='admin-dashboard__status-svg' viewBox='0 0 16 16'>
      <circle cx='8' cy='8' fill='none' r='5.5' stroke='currentColor' strokeWidth='1.5' />
      <path d='M5.2 8l1.8 1.8 3.8-4' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.5' />
    </svg>
  );
};

const formatDate = (value: string): string => {
  const date = /^\d+$/u.test(value) ? new Date(Number(value) * SECOND_MS) : new Date(value);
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
  const [availableModels, setAvailableModels] = React.useState<Array<string>>([]);
  const [currentModel, setCurrentModel] = React.useState<string>('');
  const [selectedGlobalModel, setSelectedGlobalModel] = React.useState<string>('');
  const [isSavingModel, setIsSavingModel] = React.useState<boolean>(false);
  const [modelSavedFeedback, setModelSavedFeedback] = React.useState<boolean>(false);
  const [aiEnabled, setAiEnabled] = React.useState<boolean>(true);
  const [isSavingAiEnabled, setIsSavingAiEnabled] = React.useState<boolean>(false);
  const [quotaExceeded, setQuotaExceeded] = React.useState<boolean>(false);
  const [isResettingQuota, setIsResettingQuota] = React.useState<boolean>(false);
  const [currentTime, setCurrentTime] = React.useState<number>(() => Date.now());

  const [error, setError] = React.useState<?string>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [copiedEmail, setCopiedEmail] = React.useState<?string>(null);
  const [actionBusyId, setActionBusyId] = React.useState<?number>(null);
  const [pendingAction, setPendingAction] = React.useState<?{
    action: 'delete' | 'retry',
    id: number,
    brandName: string,
    model: string,
    secondaryPrompt: string,
  }>(null);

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
      if (!response.ok) {
        const details = typeof result.details === 'string' ? ` ${result.details}` : '';
        throw new Error((result.error || 'Impossible de charger les données.') + details);
      }
      if (!Array.isArray(result.submissions)) {
        throw new Error('Dashboard indisponible.');
      }
      const fetchedSubmissions: Array<Submission> = result.submissions;

      // Update state with the fetched data
      setQuotaExceeded(Boolean(result.quota_exceeded));
      setSubmissions(fetchedSubmissions);
      if (Array.isArray(result.available_models)) {
        setAvailableModels(result.available_models);
      }
      if (typeof result.current_model === 'string') {
        const currentModelId = result.current_model;
        setCurrentModel(currentModelId);
        setSelectedGlobalModel((prev) => prev || currentModelId);
      }
      if (typeof result.ai_enabled === 'boolean') {
        setAiEnabled(result.ai_enabled);
      }
      setAuthenticated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      setAuthenticated(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  React.useEffect(() => {
    if (authenticated !== true) return undefined;
    const hasPendingEntry = submissions.some((submission) => submission.status === 'pending');
    if (!hasPendingEntry) return undefined;

    const intervalId = window.setInterval(() => {
      fetchSubmissions();
    }, PENDING_POLL_MS);
    return () => window.clearInterval(intervalId);
  }, [authenticated, fetchSubmissions, submissions]);

  React.useEffect(() => {
    if (authenticated !== true) return undefined;
    const hasCompletedEntry = submissions.some((submission) => submission.status === 'completed');
    if (!hasCompletedEntry) return undefined;

    setCurrentTime(Date.now());
    const intervalId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, REMAINING_TIME_POLL_MS);

    const handleRefresh = () => {
      if (!document.hidden) setCurrentTime(Date.now());
    };
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [authenticated, submissions]);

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

  const handleGlobalModelChange = React.useCallback((event: SyntheticEvent<HTMLSelectElement>): void => {
    setSelectedGlobalModel(event.currentTarget.value);
    setModelSavedFeedback(false);
  }, []);

  const handleSaveGlobalModel = React.useCallback(async (): Promise<void> => {
    if (!selectedGlobalModel || isSavingModel || selectedGlobalModel === currentModel) return;
    setIsSavingModel(true);
    setError(null);
    setModelSavedFeedback(false);
    try {
      const response = await fetch('/cgi-bin/admin.py', {
        body: JSON.stringify({ action: 'set_model', model: selectedGlobalModel }),
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const result = await response.json().catch(() => {
        return {};
      });
      if (!response.ok) throw new Error(result.error || 'Impossible de mettre à jour le modèle.');
      setCurrentModel(selectedGlobalModel);
      setModelSavedFeedback(true);
      window.setTimeout(() => setModelSavedFeedback(false), COPIED_FEEDBACK_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setIsSavingModel(false);
    }
  }, [currentModel, isSavingModel, selectedGlobalModel]);

  const handleAiEnabledChange = React.useCallback(async (event: SyntheticEvent<HTMLInputElement>): Promise<void> => {
    if (isSavingAiEnabled) return;
    const enabled = event.currentTarget.checked;
    setAiEnabled(enabled);
    setIsSavingAiEnabled(true);
    setError(null);
    try {
      const response = await fetch('/cgi-bin/admin.py', {
        body: JSON.stringify({ action: 'set_ai_enabled', enabled }),
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const result = await response.json().catch(() => {
        return {};
      });
      if (!response.ok) throw new Error(result.error || 'Impossible de mettre à jour le réglage IA.');
      if (typeof result.ai_enabled === 'boolean') setAiEnabled(result.ai_enabled);
    } catch (err) {
      setAiEnabled(!enabled);
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setIsSavingAiEnabled(false);
    }
  }, [isSavingAiEnabled]);

  const handleResetQuota = React.useCallback(async (): Promise<void> => {
    if (isResettingQuota) return;
    setIsResettingQuota(true);
    setError(null);
    try {
      const response = await fetch('/cgi-bin/admin.py', {
        body: JSON.stringify({ action: 'reset_quota' }),
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const result = await response.json().catch(() => {
        return {};
      });
      if (!response.ok) throw new Error(result.error || 'Impossible de réactiver le service.');
      setQuotaExceeded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setIsResettingQuota(false);
    }
  }, [isResettingQuota]);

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

  const handleRequestAction = React.useCallback(
    (event: SyntheticMouseEvent<HTMLButtonElement>): void => {
      const { action, id } = event.currentTarget.dataset;
      const submissionId = Number(id);
      if ((action !== 'delete' && action !== 'retry') || !Number.isFinite(submissionId)) return;
      const submission = submissions.find((item) => item.id === submissionId);
      setPendingAction({
        action,
        brandName: submission?.brand_name || `entrée #${submissionId}`,
        id: submissionId,
        model: submission?.model || currentModel || availableModels[0] || '',
        secondaryPrompt: '',
      });
    },
    [availableModels, currentModel, submissions],
  );

  const handlePendingActionModelChange = React.useCallback((event: SyntheticEvent<HTMLSelectElement>): void => {
    const nextModel = event.currentTarget.value;
    setPendingAction((prev) => (prev ? { ...prev, model: nextModel } : null));
  }, []);

  const handleSecondaryPromptChange = React.useCallback((event: SyntheticEvent<HTMLTextAreaElement>): void => {
    const secondaryPrompt = event.currentTarget.value;
    setPendingAction((prev) => (prev ? { ...prev, secondaryPrompt } : null));
  }, []);

  const handleToggleSent = React.useCallback(
    async (event: SyntheticMouseEvent<HTMLButtonElement>): Promise<void> => {
      const submissionId = Number(event.currentTarget.dataset.id);
      if (!Number.isFinite(submissionId)) return;
      setActionBusyId(submissionId);
      setError(null);
      try {
        const response = await fetch('/cgi-bin/admin.py', {
          body: JSON.stringify({ action: 'toggle_sent', id: submissionId }),
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        });
        const result = await response.json().catch(() => {
          return {};
        });
        if (!response.ok) throw new Error(result.error || 'Impossible de modifier le statut.');
        await fetchSubmissions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      } finally {
        setActionBusyId(null);
      }
    },
    [fetchSubmissions],
  );

  const handleConfirmAction = React.useCallback(async (): Promise<void> => {
    if (!pendingAction) return;
    const { action, id, model, secondaryPrompt } = pendingAction;
    setActionBusyId(id);
    setPendingAction(null);
    setError(null);
    try {
      /* eslint-disable camelcase */
      const payload = action === 'retry' ? { action, id, model, secondary_prompt: secondaryPrompt.trim() } : { action, id };
      /* eslint-enable camelcase */
      const response = await fetch('/cgi-bin/admin.py', {
        body: JSON.stringify(payload),
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const result = await response.json().catch(() => {
        return {};
      });
      if (!response.ok) throw new Error(result.error || 'Impossible d’effectuer cette action.');
      await fetchSubmissions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setActionBusyId(null);
    }
  }, [fetchSubmissions, pendingAction]);

  const handleCancelAction = React.useCallback(() => {
    setPendingAction(null);
  }, []);

  const handleActionOverlayMouseDown = React.useCallback(
    (event: SyntheticMouseEvent<HTMLDivElement>): void => {
      if (event.target === event.currentTarget) handleCancelAction();
    },
    [handleCancelAction],
  );

  React.useEffect(() => {
    if (!pendingAction) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingAction(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [pendingAction]);

  const modelOptions = React.useMemo(() => {
    const set = new Set(availableModels);
    if (currentModel) set.add(currentModel);
    if (pendingAction?.model) set.add(pendingAction.model);
    return Array.from(set);
  }, [availableModels, currentModel, pendingAction]);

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
          <h1>Egon Brand Flash Dashboard</h1>
          <div className='admin-dashboard__header-controls'>
            <label className='admin-dashboard__ai-toggle'>
              <span className='admin-dashboard__ai-toggle-label'>IA activée</span>
              <input
                checked={aiEnabled}
                disabled={isSavingAiEnabled}
                onChange={handleAiEnabledChange}
                type='checkbox'
              />
              <span aria-hidden='true' className='admin-dashboard__ai-toggle-track' />
            </label>
            {modelOptions.length > 0 ? (
              <div className='admin-dashboard__model-control'>
                <label htmlFor='admin-active-model'>Modèle par défaut</label>
                <select id='admin-active-model' onChange={handleGlobalModelChange} value={selectedGlobalModel}>
                  {modelOptions.map((modelId) => (
                    <option key={modelId} value={modelId}>
                      {modelId}
                    </option>
                  ))}
                </select>
                <button className='outlined-button' disabled={isSavingModel || selectedGlobalModel === currentModel} onClick={handleSaveGlobalModel} type='button'>
                  {getGlobalModelButtonLabel(isSavingModel, modelSavedFeedback)}
                </button>
              </div>
            ) : null}
            <button className='outlined-button' onClick={handleLogout} type='button'>
              Déconnexion
            </button>
          </div>
        </header>
        {error ? (
          <p className='admin-dashboard__error' role='alert'>
            {error}
          </p>
        ) : null}
        {quotaExceeded ? (
          <div className='admin-dashboard__quota-banner' role='alert'>
            <span>Budget OpenAI atteint — le formulaire public est temporairement en pause. Rechargez vos crédits OpenAI puis réactivez le service.</span>
            <button className='outlined-button' disabled={isResettingQuota} onClick={handleResetQuota} type='button'>
              {isResettingQuota ? 'Réactivation...' : 'Réactiver le service'}
            </button>
          </div>
        ) : null}
        <div className='admin-dashboard__table-wrapper'>
          <table>
            <thead>
              <tr>
                <th>Créé le</th>
                <th>Prospect</th>
                <th aria-label='Liens' />
                <th>PPTX</th>
                <th>Statut</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* eslint-disable-next-line max-lines-per-function */}
              {submissions.map((submission) => {
                const statusLabel = getStatusLabel(submission.status);
                const remainingTime = submission.status === 'completed' ? formatRemainingTime(submission.answer_deadline, currentTime) : null;
                return (
                  <tr key={submission.id}>
                    <td>{formatDate(submission.created_at)}</td>
                    <td>
                      <div className='admin-dashboard__prospect'>
                        <div className='admin-dashboard__brand-name'>{submission.brand_name}</div>
                        <div className='admin-dashboard__contact-name'>
                          {[submission.first_name, submission.last_name].filter(Boolean).join(' ') || NO_VALUE}
                          {submission.job_title ? ` — ${submission.job_title}` : ''}
                        </div>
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
                      </div>
                    </td>
                    <td>
                      <div className='admin-dashboard__prospect-links'>
                        {submission.website_url ? (
                          <a aria-label='Ouvrir le site web' className='admin-dashboard__prospect-link' data-tooltip='Site web' href={submission.website_url} rel='noopener noreferrer' target='_blank'>
                            <svg aria-hidden='true' viewBox='0 0 16 16'>
                              <circle cx='8' cy='8' fill='none' r='5.5' stroke='currentColor' strokeWidth='1.3' />
                              <path d='M2.7 8h10.6M8 2.5c1.6 1.7 2.4 3.5 2.4 5.5S9.6 12 8 13.5C6.4 12 5.6 10.2 5.6 8S6.4 4.2 8 2.5z' fill='none' stroke='currentColor' strokeWidth='1.3' />
                            </svg>
                          </a>
                        ) : null}
                        {submission.instagram_url ? (
                          <a
                            aria-label='Ouvrir le compte Instagram'
                            className='admin-dashboard__prospect-link'
                            data-tooltip='Instagram'
                            href={submission.instagram_url}
                            rel='noopener noreferrer'
                            target='_blank'
                          >
                            <svg aria-hidden='true' viewBox='0 0 16 16'>
                              <rect fill='none' height='10' rx='3' stroke='currentColor' strokeWidth='1.3' width='10' x='3' y='3' />
                              <circle cx='8' cy='8' fill='none' r='2.4' stroke='currentColor' strokeWidth='1.3' />
                              <circle cx='11.5' cy='4.8' fill='currentColor' r='0.7' />
                            </svg>
                          </a>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      {submission.pptx_url ? (
                        <a
                          aria-label={`Télécharger le PPTX de ${submission.brand_name}`}
                          className='admin-dashboard__download-button'
                          data-tooltip='Télécharger le PPTX'
                          href={submission.pptx_url}
                          rel='noopener noreferrer'
                          target='_blank'
                        >
                          <svg aria-hidden='true' viewBox='0 0 16 16'>
                            <path d='M8 2v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.5' />
                          </svg>
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <div className='admin-dashboard__status-cell'>
                        <span
                          aria-label={statusLabel}
                          className={`admin-dashboard__status status-${submission.status in STATUS_CONFIG ? submission.status : 'failed'}`}
                          data-tooltip={getStatusTooltip(submission.status, submission.error_message)}
                          role='img'
                        >
                          <span aria-hidden='true' className='admin-dashboard__status-icon'>
                            {renderStatusIcon(submission.status in STATUS_CONFIG ? submission.status : 'failed')}
                          </span>
                        </span>
                        {remainingTime ? (
                          <span
                            aria-label={remainingTime.overdue ? `Dépassé de ${remainingTime.label}` : `Temps restant ${remainingTime.label}`}
                            className={`admin-dashboard__remaining-time${remainingTime.overdue ? ' admin-dashboard__remaining-time-overdue' : ''}`}
                          >
                            {remainingTime.label}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className='admin-dashboard__actions'>
                        {submission.status === 'completed' || submission.status === 'sent' ? (
                          <button
                            aria-label={submission.status === 'sent' ? 'Marquer comme non envoyé' : 'Marquer comme envoyé'}
                            className='admin-dashboard__action-button'
                            data-id={String(submission.id)}
                            data-tooltip={submission.status === 'sent' ? 'Marquer comme non envoyé' : 'Marquer comme envoyé'}
                            disabled={actionBusyId === submission.id}
                            onClick={handleToggleSent}
                            type='button'
                          >
                            {renderPaperPlane('', submission.status === 'sent')}
                          </button>
                        ) : null}
                        {submission.status === 'failed' || submission.status === 'completed' ? (
                          <button
                            aria-label={`Relancer ${submission.brand_name}`}
                            className='admin-dashboard__action-button'
                            data-action='retry'
                            data-id={String(submission.id)}
                            data-tooltip='Relancer'
                            disabled={actionBusyId === submission.id}
                            onClick={handleRequestAction}
                            type='button'
                          >
                            <svg aria-hidden='true' viewBox='0 0 16 16'>
                              <path d='M12.8 5.5A5.5 5.5 0 105.5 12M12.8 2.5v3h-3' fill='none' stroke='currentColor' strokeLinecap='round' strokeLinejoin='round' strokeWidth='1.5' />
                            </svg>
                          </button>
                        ) : null}
                        <button
                          aria-label={`Supprimer ${submission.brand_name}`}
                          className='admin-dashboard__action-button admin-dashboard__action-button-danger'
                          data-action='delete'
                          data-id={String(submission.id)}
                          data-tooltip='Supprimer'
                          disabled={actionBusyId === submission.id}
                          onClick={handleRequestAction}
                          type='button'
                        >
                          <svg aria-hidden='true' viewBox='0 0 16 16'>
                            <path
                              d='M3 4.5h10M6 4.5V3h4v1.5M5 6.5v6M8 6.5v6M11 6.5v6M4 4.5l.7 9h6.6l.7-9'
                              fill='none'
                              stroke='currentColor'
                              strokeLinecap='round'
                              strokeLinejoin='round'
                              strokeWidth='1.3'
                            />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
      {pendingAction ? (
        <div aria-labelledby='admin-action-title' aria-modal='true' className='admin-dashboard__modal-overlay' onMouseDown={handleActionOverlayMouseDown} role='dialog'>
          <div className='admin-dashboard__modal admin-dashboard__confirmation-modal'>
            <header className='admin-dashboard__modal-header'>
              <div>
                <p>Confirmation</p>
                <h2 id='admin-action-title'>{pendingAction.action === 'delete' ? 'Supprimer cette entrée ?' : 'Relancer cette entrée ?'}</h2>
              </div>
            </header>
            <div className='admin-dashboard__confirmation-copy'>
              <p>{pendingAction.action === 'delete' ? `L’entrée « ${pendingAction.brandName} » sera définitivement supprimée.` : `Le diagnostic « ${pendingAction.brandName} » sera relancé.`}</p>
              {pendingAction.action === 'retry' && modelOptions.length > 0 ? (
                <div className='admin-dashboard__modal-field'>
                  <label htmlFor='admin-retry-model'>Modèle à utiliser</label>
                  <select id='admin-retry-model' onChange={handlePendingActionModelChange} value={pendingAction.model}>
                    {modelOptions.map((modelId) => (
                      <option key={modelId} value={modelId}>
                        {modelId}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {pendingAction.action === 'retry' ? (
                <div className='admin-dashboard__modal-field'>
                  <label htmlFor='admin-secondary-prompt'>Prompt secondaire (optionnel)</label>
                  <textarea
                    id='admin-secondary-prompt'
                    maxLength='4000'
                    onChange={handleSecondaryPromptChange}
                    placeholder='Ajoutez des instructions complémentaires...'
                    rows='5'
                    value={pendingAction.secondaryPrompt}
                  />
                </div>
              ) : null}
            </div>
            <footer className='admin-dashboard__modal-footer'>
              <button className='outlined-button' onClick={handleCancelAction} type='button'>
                Annuler
              </button>
              <button
                className={pendingAction.action === 'delete' ? 'outlined-button admin-dashboard__confirm-danger' : 'outlined-button'}
                disabled={actionBusyId !== null}
                onClick={handleConfirmAction}
                type='button'
              >
                {pendingAction.action === 'delete' ? 'Supprimer' : 'Relancer'}
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AdminDashboard;
