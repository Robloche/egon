/* @flow */

import './BrandFlash.scss';
import * as React from 'react';
import Footer from './Footer';
import Header from './Header';
import SeoHead from './SeoHead';
import { useSelector } from 'react-redux';

// eslint-disable-next-line max-lines-per-function
const BrandFlash = (): React.Node => {
  const language = useSelector((state) => state.language);
  const loadedAtRef = React.useRef<number>(Date.now());

  const [error, setError] = React.useState<?string>(null);
  const [hasSubmitted, setHasSubmitted] = React.useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  const handleSubmit = React.useCallback(
    async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (isSubmitting) return;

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
          headers: {
            'Content-Type': 'application/json',
          },
          method: 'POST',
        });

        const result = await response.json().catch(() => {
          return {};
        });

        if (!response.ok) {
          throw new Error(result.error || "Une erreur est survenue lors de l'envoi.");
        }

        formElement.reset();
        setHasSubmitted(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, language],
  );

  return (
    <div className='page page-brand-flash' id='top'>
      <SeoHead path='/brand-flash' title='Egon Brand Flash' />
      <Header />
      <main className='page-brand-flash__content'>
        <h1 className='title'>Egon Brand Flash</h1>
        <form className='page-brand-flash__form' onSubmit={handleSubmit}>
          <input name='language' type='hidden' value={language} />
          <div aria-hidden='true' style={{ left: '-9999px', opacity: 0, pointerEvents: 'none', position: 'absolute' }}>
            <label htmlFor='confirm_code'>Code</label>
            <input autoComplete='new-password' id='confirm_code' name='confirm_code' tabIndex='-1' type='text' />
          </div>

          <div className='page-brand-flash__row'>
            <div className='page-brand-flash__field'>
              <label htmlFor='first_name'>Prénom</label>
              <input id='first_name' name='first_name' required type='text' />
            </div>
            <div className='page-brand-flash__field'>
              <label htmlFor='last_name'>Nom</label>
              <input id='last_name' name='last_name' required type='text' />
            </div>
          </div>

          <div className='page-brand-flash__row'>
            <div className='page-brand-flash__field'>
              <label htmlFor='job_title'>Fonction (optionnel)</label>
              <input id='job_title' name='job_title' type='text' />
            </div>
            <div className='page-brand-flash__field'>
              <label htmlFor='email'>Adresse e-mail</label>
              <input id='email' name='email' required type='email' />
            </div>
          </div>

          <label htmlFor='brand_name'>Nom de la marque</label>
          <input id='brand_name' name='brand_name' required type='text' />

          <div className='page-brand-flash__row'>
            <div className='page-brand-flash__field'>
              <label htmlFor='website_url'>URL du site web</label>
              <input id='website_url' name='website_url' required type='url' />
            </div>
            <div className='page-brand-flash__field'>
              <label htmlFor='instagram_url'>Compte Instagram (optionnel)</label>
              <input id='instagram_url' name='instagram_url' placeholder='@marque ou URL' type='text' />
            </div>
          </div>

          <label htmlFor='industry'>Secteur d&apos;activité</label>
          <input id='industry' name='industry' required type='text' />
          <label htmlFor='competitors'>Principaux compétiteurs</label>
          <textarea id='competitors' name='competitors' required rows='3' />
          <label htmlFor='strategic_challenge'>Challenges stratégiques (optionnel)</label>
          <textarea id='strategic_challenge' name='strategic_challenge' rows='5' />
          <button disabled={isSubmitting} type='submit'>
            {isSubmitting ? 'Envoi...' : 'Analyser'}
          </button>
        </form>

        {error ? (
          <div className='page-brand-flash__error' role='alert'>
            <p>{error}</p>
          </div>
        ) : null}

        {hasSubmitted ? <p className='page-brand-flash__result'>Merci pour votre confiance. Votre analyse Egon Brand Flash vous parviendra sous 48h.</p> : null}
      </main>
      <Footer />
    </div>
  );
};

export default BrandFlash;
