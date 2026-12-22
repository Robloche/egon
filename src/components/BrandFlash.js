/* @flow */

import './BrandFlash.scss';
import * as React from 'react';
import SeoHead from './SeoHead';
import logo from '../assets/svg/logo.svg';
import { useSelector } from 'react-redux';

const TWO = 2;
const LAST_STEP = 2;
const STEP_LABELS = ['ÉTAPE 01 / 03', 'ÉTAPE 02 / 03', 'ÉTAPE 03 / 03'];
const STEP_TITLES = ['Votre marque', 'Votre marque', 'Vous'];

const getMainSiteUrl = (): string => {
  const { hostname, origin } = window.location;
  const normalizedHostname = hostname.toLowerCase();
  if (normalizedHostname === 'localhost' || normalizedHostname === '127.0.0.1') return origin;
  if (normalizedHostname.includes('dev-test') || normalizedHostname.startsWith('brandflash-dev-test.')) {
    return `${window.location.protocol}//dev-test.egonparis.com/`;
  }
  return `${window.location.protocol}//egonparis.com/`;
};

const isValidWebsite = (value: string): boolean => {
  const trimmedValue = value.trim();
  if (!trimmedValue) return false;
  if (/^https?:\/\/\S+$/iu.test(trimmedValue)) {
    return /^https?:\/\/(?:www\.)?[^/\s]+\.[^\s/]+(?:\/.*)?$/iu.test(trimmedValue);
  }
  return /^(?:www\.)?[^/\s]+\.[^\s/]+(?:\/.*)?$/iu.test(trimmedValue);
};

const getSubmitLabel = (isSubmitting: boolean, step: number): string => {
  if (isSubmitting) return 'Envoi...';
  if (step === LAST_STEP) return 'Lancer mon Brand Flash';
  return 'Continuer';
};

// eslint-disable-next-line max-lines-per-function
const BrandFlash = (): React.Node => {
  const language = useSelector((state) => state.language);
  const loadedAtRef = React.useRef<number>(Date.now());
  const canvasRef = React.useRef<?HTMLCanvasElement>(null);
  const formRef = React.useRef<?HTMLFormElement>(null);

  const [error, setError] = React.useState<?string>(null);
  const [hasSubmitted, setHasSubmitted] = React.useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [isMethodOpen, setIsMethodOpen] = React.useState<boolean>(false);
  const [step, setStep] = React.useState(0);

  React.useEffect(() => {
    const dialog = document.querySelector('#brand-flash-method-dialog');
    if (!(dialog instanceof HTMLDialogElement)) return;
    if (isMethodOpen && !dialog.open) dialog.showModal();
  }, [isMethodOpen]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext('2d');
    if (!context) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationFrame = 0;

    /* eslint-disable no-magic-numbers */
    const draw = (time: number) => {
      const angle = time * 0.0007;
      context.clearRect(0, 0, 1500, 750);
      const gradient = context.createLinearGradient(80, 0, 1430, 0);
      ['#405e66', '#8d9d78', '#d6c126', '#9e903e', '#3a1401'].forEach((color, index) => {
        gradient.addColorStop(index / 4, color);
      });
      context.fillStyle = gradient;
      context.strokeStyle = gradient;

      for (let k = 0; k < 123; k++) {
        const u = k / 122;
        context.beginPath();
        for (let j = 0; j <= 340; j++) {
          const v = j / 340;
          const envelope = Math.sin(Math.PI * v) ** 0.82;
          const wave = 2 * Math.PI * v + u * 2.9 + angle * 0.35;
          const x = 40 + 1410 * v + envelope * 90 * Math.sin(wave + u * 2);
          const y = 371 + envelope * (186 * Math.sin(7.5 * v + u * 3 + angle * 0.32) + 124 * Math.cos(11 * v - u * 4 + angle * 0.45) + 44 * Math.sin(wave * 2)) + 65 * (u - 0.5);
          context.globalAlpha = envelope * 0.75;
          context.fillRect(x, y, 2.7, 2.7);
          context.lineTo(x, y);
        }
        context.globalAlpha = 0.105;
        context.lineWidth = 1.2;
        context.stroke();
      }
      if (!reduceMotion) animationFrame = window.requestAnimationFrame(draw);
    };
    /* eslint-enable no-magic-numbers */

    draw(0);
    return () => window.cancelAnimationFrame(animationFrame);
  }, []);

  const validateCurrentStep = React.useCallback(() => {
    const form = formRef.current;
    if (!form) return false;
    const stepFields = form.querySelectorAll(`[data-step="${step}"] input, [data-step="${step}"] textarea`);
    const fields = Array.from(stepFields);
    return fields.every((field) => {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return true;
      if (field instanceof HTMLInputElement && field.name === 'website_url') {
        if (isValidWebsite(field.value)) {
          field.setCustomValidity('');
        } else {
          field.setCustomValidity('Veuillez respecter le format requis.');
        }
      }
      return field.checkValidity();
    });
  }, [step]);

  const handleNext = React.useCallback(() => {
    if (!validateCurrentStep()) {
      formRef.current?.reportValidity();
      return;
    }
    setError(null);
    setStep((current) => Math.min(current + 1, LAST_STEP));
  }, [validateCurrentStep]);

  const handleBack = React.useCallback(() => {
    setError(null);
    setStep((current) => Math.max(current - 1, 0));
  }, []);

  const handleSubmit = React.useCallback(
    async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (step < LAST_STEP) {
        handleNext();
        return;
      }
      if (isSubmitting) return;
      if (!validateCurrentStep()) {
        formRef.current?.reportValidity();
        return;
      }

      setError(null);
      setHasSubmitted(false);

      const formElement = event.currentTarget;
      const rawFormData = new FormData(formElement);
      const email = String(rawFormData.get('email') || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
        setError('Veuillez saisir une adresse e-mail valide.');
        return;
      }

      setIsSubmitting(true);
      const elapsedMs = Date.now() - loadedAtRef.current;
      loadedAtRef.current = Date.now();

      /* eslint-disable camelcase */
      const payload = {
        brand_name: String(rawFormData.get('brand_name') || '').trim(),
        competitors: String(rawFormData.get('competitors') || '').trim(),
        elapsed_ms: elapsedMs,
        email,
        fax: String(rawFormData.get('confirm_code') || '').trim(),
        first_name: String(rawFormData.get('first_name') || '').trim(),
        industry: String(rawFormData.get('industry') || '').trim(),
        instagram_url: String(rawFormData.get('instagram_url') || '').trim(),
        job_title: String(rawFormData.get('job_title') || '').trim(),
        language: String(rawFormData.get('language') || language || 'fr').trim(),
        last_name: String(rawFormData.get('last_name') || '').trim(),
        strategic_challenge: String(rawFormData.get('strategic_challenge') || '').trim(),
        website_url: String(rawFormData.get('website_url') || '').trim(),
      };
      /* eslint-enable camelcase */

      try {
        const response = await fetch('/cgi-bin/generate.py', {
          body: JSON.stringify(payload),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        });
        const result = await response.json().catch(() => {
          return {};
        });
        if (!response.ok) throw new Error(result.error || "Une erreur est survenue lors de l'envoi.");

        formElement.reset();
        setStep(0);
        setHasSubmitted(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [handleNext, isSubmitting, language, step, validateCurrentStep],
  );

  const openMethod = React.useCallback(() => {
    setIsMethodOpen(true);
  }, []);

  const closeMethod = React.useCallback(() => {
    const dialog = document.querySelector('#brand-flash-method-dialog');
    if (dialog instanceof HTMLDialogElement && dialog.open) dialog.close();
    setIsMethodOpen(false);
  }, []);

  const handleMethodBackdropClick = React.useCallback(
    (event: SyntheticMouseEvent<HTMLDialogElement>): void => {
      if (event.target === event.currentTarget) closeMethod();
    },
    [closeMethod],
  );

  const handleMethodCancel = React.useCallback(
    (event: SyntheticEvent<HTMLDialogElement>): void => {
      event.preventDefault();
      closeMethod();
    },
    [closeMethod],
  );

  const resetForm = React.useCallback(() => {
    formRef.current?.reset();
    setError(null);
    setHasSubmitted(false);
    setStep(0);
  }, []);

  return (
    <div className='page page-brand-flash' id='top'>
      <SeoHead path='/brand-flash' title='Egon Brand Flash' />
      <header className='brand-flash__header'>
        <div className='brand-flash__header-brand'>
          <a aria-label='Retour au site Egon' href={getMainSiteUrl()} rel='noopener noreferrer'>
            <img alt='Egon Paris' draggable={false} src={logo} />
          </a>
          <strong>Brand Flash</strong>
        </div>
        <button className='brand-flash__method-button' onClick={openMethod} type='button'>
          La méthode <span>?</span>
        </button>
      </header>

      <main className='brand-flash__main'>
        <article className='brand-flash__intro'>
          <h1>
            <span>Votre marque est-elle</span>
            <em>aussi singulière</em>
            <span>qu&apos;elle le mérite ?</span>
          </h1>
          <p>Avec Egon Brand Flash, découvrez gratuitement ce qui vous distingue, évaluez votre indice de singularité et ouvrez de nouvelles perspectives pour votre marque.</p>
          <canvas aria-hidden='true' className='brand-flash__canvas' height='750' ref={canvasRef} width='1500' />
        </article>

        {hasSubmitted ? (
          <div className='brand-flash__form brand-flash__success'>
            <small>MERCI</small>
            <h2>Votre analyse est lancée</h2>
            <p>Votre diagnostic Egon Brand Flash vous sera envoyé sous 48 heures.</p>
            <div className='brand-flash__action'>
              <button className='brand-flash__next' onClick={resetForm} type='button'>
                Nouvelle analyse <b>→</b>
              </button>
            </div>
          </div>
        ) : (
          <form className='brand-flash__form' noValidate onSubmit={handleSubmit} ref={formRef}>
            <input name='language' type='hidden' value={language} />
            <div aria-hidden='true' className='brand-flash__hp'>
              <label htmlFor='confirm_code'>Code</label>
              <input autoComplete='new-password' id='confirm_code' name='confirm_code' tabIndex='-1' type='text' />
            </div>
            <div className='brand-flash__progress'>
              <small aria-live='polite'>{STEP_LABELS[step]}</small>
              <div aria-label={`Étape ${step + 1} sur 3`} role='progressbar'>
                {[0, 1, TWO].map((index) => (
                  <i className={index <= step ? 'active' : ''} key={index} />
                ))}
              </div>
            </div>

            <section data-step='0' hidden={step !== 0}>
              <h2>{STEP_TITLES[0]}</h2>
              <label htmlFor='brand_name'>Nom de la marque</label>
              <input autoComplete='organization' id='brand_name' name='brand_name' placeholder='Maison Exemple' required={step === 0} type='text' />
              <label htmlFor='website_url'>Site web</label>
              <input id='website_url' inputMode='url' name='website_url' placeholder='www.maison-exemple.fr' required={step === 0} type='text' />
              <label htmlFor='industry'>Secteur d&apos;activité</label>
              <input id='industry' list='brand-flash-sectors' name='industry' placeholder='Ex. Vins et spiritueux' required={step === 0} type='text' />
              <datalist id='brand-flash-sectors'>
                <option>Vins et spiritueux</option>
                <option>Hôtellerie et voyages</option>
                <option>Gastronomie</option>
                <option>Mode</option>
                <option>Horlogerie et joaillerie</option>
                <option>Parfums et beauté</option>
                <option>Art de vivre</option>
              </datalist>
              <label htmlFor='instagram_url'>
                Instagram <span>(facultatif)</span>
              </label>
              <input id='instagram_url' name='instagram_url' placeholder='@votremarque ou URL' type='text' />
            </section>

            <section data-step='1' hidden={step !== 1}>
              <h2>{STEP_TITLES[1]}</h2>
              <label htmlFor='competitors'>Principaux concurrents</label>
              <textarea id='competitors' name='competitors' placeholder='Indiquez les marques auxquelles vous souhaitez vous comparer.' required={step === 1} rows='4' />
              <label htmlFor='strategic_challenge'>
                Enjeux stratégiques <span>(facultatif)</span>
              </label>
              <textarea id='strategic_challenge' name='strategic_challenge' placeholder='Que souhaitez-vous faire évoluer dans la perception de votre marque ?' rows='4' />
            </section>

            <section data-step='2' hidden={step !== TWO}>
              <h2>{STEP_TITLES[TWO]}</h2>
              <label htmlFor='first_name'>Prénom</label>
              <input autoComplete='given-name' id='first_name' name='first_name' required={step === TWO} type='text' />
              <label htmlFor='last_name'>Nom</label>
              <input autoComplete='family-name' id='last_name' name='last_name' required={step === TWO} type='text' />
              <label htmlFor='job_title'>
                Fonction <span>(facultatif)</span>
              </label>
              <input autoComplete='organization-title' id='job_title' name='job_title' type='text' />
              <label htmlFor='email'>Adresse e-mail</label>
              <input autoComplete='email' id='email' name='email' required={step === TWO} type='email' />
            </section>

            {error ? (
              <div className='brand-flash__error' role='alert'>
                <p>{error}</p>
              </div>
            ) : null}

            <div className='brand-flash__action'>
              {step > 0 ? (
                <button className='brand-flash__back' onClick={handleBack} type='button'> 
                  Retour
                </button>
              ) : null}
              <button className='brand-flash__next' disabled={isSubmitting} type='submit'>
                {getSubmitLabel(isSubmitting, step)} <b>→</b>
              </button>
            </div>
          </form>
        )}
      </main>

      <footer className='brand-flash__footer'>
        <a href={getMainSiteUrl()} rel='noopener noreferrer'>
          egonparis.com
        </a>
        <span>BRAND FLASH &nbsp; / &nbsp; V.1.2</span>
      </footer>

      {isMethodOpen ? (
        <dialog className='brand-flash__dialog' id='brand-flash-method-dialog' onCancel={handleMethodCancel} onMouseDown={handleMethodBackdropClick}>
          <h2>La méthode EGON</h2>
          <p>À partir de vos contenus publics et de ceux de vos concurrents, EGON distingue les codes partagés par votre secteur des signes qui vous sont propres.</p>
          <p>
            Les neuf dimensions composent l&apos;<b>EGON Singularity Index</b>. Elles couvrent la singularité, le positionnement, la désirabilité, la cohérence, la narration, l&apos;identité visuelle,
            l&apos;émotion et l&apos;expérience digitale.
          </p>
          <p>Ce premier diagnostic met en lumière trois forces, trois pistes à explorer et une question stratégique pour votre marque.</p>
          <button className='brand-flash__next' onClick={closeMethod} type='button'>
            Fermer
          </button>
        </dialog>
      ) : null}
    </div>
  );
};

export default BrandFlash;
