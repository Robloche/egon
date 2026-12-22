/* @flow */

/* eslint-disable sort-imports */
import './BrandFlash.scss';
import * as React from 'react';
import { Localizer } from '../helpers/localizer';
import { useSelector } from 'react-redux';
import logo from '../assets/svg/logo.svg';
import SeoHead from './SeoHead';
/* eslint-enable sort-imports */

const TWO = 2;
const LAST_STEP = 2;
const STEP_LABEL_KEYS = ['brandflash.step.label1', 'brandflash.step.label2', 'brandflash.step.label3'];
const STEP_TITLE_KEYS = ['brandflash.step.title_brand', 'brandflash.step.title_brand', 'brandflash.step.title_you'];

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
  if (isSubmitting) return Localizer.localize('brandflash.submit.sending');
  if (step === LAST_STEP) return Localizer.localize('brandflash.submit.launch');
  return Localizer.localize('brandflash.submit.continue');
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
          field.setCustomValidity(Localizer.localize('brandflash.validation.website_format'));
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
        setError(Localizer.localize('brandflash.validation.email'));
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
        if (!response.ok) throw new Error(result.error || Localizer.localize('brandflash.error.submit'));

        formElement.reset();
        setStep(0);
        setHasSubmitted(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : Localizer.localize('brandflash.error.unexpected'));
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

  return (
    <div className='page page-brand-flash' id='top'>
      <SeoHead path='/brand-flash' title='Egon Brand Flash' />
      <header className='brand-flash__header'>
        <div className='brand-flash__header-brand'>
          <a aria-label={Localizer.localize('brandflash.header.back_to_site')} href={getMainSiteUrl()} rel='noopener noreferrer'>
            <img alt='Egon Paris' draggable={false} src={logo} />
          </a>
          <strong>Brand Flash</strong>
        </div>
        <button className='brand-flash__method-button' onClick={openMethod} type='button'>
          {Localizer.localize('brandflash.header.method')} <span>?</span>
        </button>
      </header>

      <main className='brand-flash__main'>
        <article className='brand-flash__intro'>
          <h1>
            <span>{Localizer.localize('brandflash.intro.title1')}</span>
            <em>{Localizer.localize('brandflash.intro.title2')}</em>
            <span>{Localizer.localize('brandflash.intro.title3')}</span>
          </h1>
          <p>{Localizer.localize('brandflash.intro.description')}</p>
          <canvas aria-hidden='true' className='brand-flash__canvas' height='750' ref={canvasRef} width='1500' />
        </article>

        {hasSubmitted ? (
          <div className='brand-flash__form brand-flash__success'>
            <small>{Localizer.localize('brandflash.success.label')}</small>
            <h2>{Localizer.localize('brandflash.success.title')}</h2>
            <p>{Localizer.localize('brandflash.success.description')}</p>
          </div>
        ) : (
          <form className='brand-flash__form' noValidate onSubmit={handleSubmit} ref={formRef}>
            <input name='language' type='hidden' value={language} />
            <div aria-hidden='true' className='brand-flash__hp'>
              <label htmlFor='confirm_code'>{Localizer.localize('brandflash.hidden_code')}</label>
              <input autoComplete='new-password' id='confirm_code' name='confirm_code' tabIndex='-1' type='text' />
            </div>
            <div className='brand-flash__progress'>
              <small aria-live='polite'>{Localizer.localize(STEP_LABEL_KEYS[step])}</small>
              <div aria-label={Localizer.localize('brandflash.progress.label', { step: step + 1 })} role='progressbar'>
                {[0, 1, TWO].map((index) => (
                  <i className={index <= step ? 'active' : ''} key={index} />
                ))}
              </div>
            </div>

            <section data-step='0' hidden={step !== 0}>
              <h2>{Localizer.localize(STEP_TITLE_KEYS[0])}</h2>
              <label htmlFor='brand_name'>{Localizer.localize('brandflash.field.brand_name')}</label>
              <input autoComplete='organization' id='brand_name' name='brand_name' placeholder={Localizer.localize('brandflash.placeholder.brand_name')} required={step === 0} type='text' />
              <label htmlFor='website_url'>{Localizer.localize('brandflash.field.website')}</label>
              <input id='website_url' inputMode='url' name='website_url' placeholder={Localizer.localize('brandflash.placeholder.website')} required={step === 0} type='text' />
              <label htmlFor='industry'>{Localizer.localize('brandflash.field.industry')}</label>
              <input id='industry' list='brand-flash-sectors' name='industry' placeholder={Localizer.localize('brandflash.placeholder.industry')} required={step === 0} type='text' />
              <datalist id='brand-flash-sectors'>
                <option>{Localizer.localize('brandflash.sector.wines_spirits')}</option>
                <option>{Localizer.localize('brandflash.sector.hospitality_travel')}</option>
                <option>{Localizer.localize('brandflash.sector.gastronomy')}</option>
                <option>{Localizer.localize('brandflash.sector.fashion')}</option>
                <option>{Localizer.localize('brandflash.sector.watchmaking_jewelry')}</option>
                <option>{Localizer.localize('brandflash.sector.fragrance_beauty')}</option>
                <option>{Localizer.localize('brandflash.sector.arts_living')}</option>
              </datalist>
              <label htmlFor='instagram_url'>
                Instagram <span>{Localizer.localize('brandflash.optional')}</span>
              </label>
              <input id='instagram_url' name='instagram_url' placeholder={Localizer.localize('brandflash.placeholder.instagram')} type='text' />
            </section>

            <section data-step='1' hidden={step !== 1}>
              <h2>{Localizer.localize(STEP_TITLE_KEYS[1])}</h2>
              <label htmlFor='competitors'>{Localizer.localize('brandflash.field.competitors')}</label>
              <textarea id='competitors' name='competitors' placeholder={Localizer.localize('brandflash.placeholder.competitors')} required={step === 1} rows='4' />
              <label htmlFor='strategic_challenge'>
                {Localizer.localize('brandflash.field.strategic_challenge')} <span>{Localizer.localize('brandflash.optional')}</span>
              </label>
              <textarea id='strategic_challenge' name='strategic_challenge' placeholder={Localizer.localize('brandflash.placeholder.strategic_challenge')} rows='4' />
            </section>

            <section data-step='2' hidden={step !== TWO}>
              <h2>{Localizer.localize(STEP_TITLE_KEYS[TWO])}</h2>
              <label htmlFor='first_name'>{Localizer.localize('brandflash.field.first_name')}</label>
              <input autoComplete='given-name' id='first_name' name='first_name' required={step === TWO} type='text' />
              <label htmlFor='last_name'>{Localizer.localize('brandflash.field.last_name')}</label>
              <input autoComplete='family-name' id='last_name' name='last_name' required={step === TWO} type='text' />
              <label htmlFor='job_title'>
                {Localizer.localize('brandflash.field.job_title')} <span>{Localizer.localize('brandflash.optional')}</span>
              </label>
              <input autoComplete='organization-title' id='job_title' name='job_title' type='text' />
              <label htmlFor='email'>{Localizer.localize('brandflash.field.email')}</label>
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
                  {Localizer.localize('brandflash.action.back')}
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
          <h2>{Localizer.localize('brandflash.method.title')}</h2>
          <p>{Localizer.localize('brandflash.method.paragraph1')}</p>
          <p>{Localizer.localize('brandflash.method.paragraph2')}</p>
          <p>{Localizer.localize('brandflash.method.paragraph3')}</p>
          <button className='brand-flash__next' onClick={closeMethod} type='button'>
            {Localizer.localize('brandflash.action.close')}
          </button>
        </dialog>
      ) : null}
    </div>
  );
};

export default BrandFlash;
