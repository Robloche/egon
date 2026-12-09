/* @flow */

import * as React from 'react';
import { Localizer } from '../helpers/localizer';
import { SUPPORTED_LANGS } from '../index';
import { useEffect } from 'react';
import { useSelector } from 'react-redux';

type MetaTagSpec = {|
  attribute: 'name' | 'property',
  key: string,
  content: string,
|};

/* eslint-disable react/require-default-props */
type Props = {|
  +author?: string,
  +description?: string,
  +extraMeta?: Array<MetaTagSpec>,
  +image?: string,
  +jsonLd?: Object,
  +ogDescription?: string,
  +ogType?: 'website' | 'book' | 'article',
  +path: string,
  +robots?: string,
  +title?: string,
|};
/* eslint-enable react/require-default-props */

const BASE_URL = 'https://egonparis.com';
const EMPTY_EXTRA_META: Array<MetaTagSpec> = [];

const updateMetaTag = (attribute: 'name' | 'property', key: string, content: string) => {
  const existing = document.head?.querySelector(`meta[${attribute}="${key}"]`);

  if (existing) {
    const previousContent = existing.getAttribute('content');
    existing.setAttribute('content', content);
    return () => {
      if (previousContent === null) {
        existing.removeAttribute('content');
      } else {
        existing.setAttribute('content', previousContent);
      }
    };
  }

  const meta = document.createElement('meta');
  meta.setAttribute(attribute, key);
  meta.setAttribute('content', content);
  document.head?.appendChild(meta);

  return () => meta.remove();
};

const updateLinkTag = (attribute: 'rel' | 'hreflang', key: string, href: string) => {
  const selector = attribute === 'rel' ? `link[rel="${key}"]` : `link[rel="alternate"][hreflang="${key}"]`;
  const existing = document.head?.querySelector(selector);

  if (existing) {
    const previousHref = existing.getAttribute('href');
    existing.setAttribute('href', href);
    return () => {
      if (previousHref === null) {
        existing.removeAttribute('href');
      } else {
        existing.setAttribute('href', previousHref);
      }
    };
  }

  const link = document.createElement('link');
  if (attribute === 'rel') {
    link.setAttribute('rel', key);
  } else {
    link.setAttribute('rel', 'alternate');
    link.setAttribute('hreflang', key);
  }
  link.setAttribute('href', href);
  document.head?.appendChild(link);

  return () => link.remove();
};

const addJsonLdScript = (schema: Object) => {
  const script = document.createElement('script');
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(schema);
  document.head?.appendChild(script);

  return () => script.remove();
};

const SeoHead = ({
  author,
  description = Localizer.localize('seo.meta_description.default', { skipNbsp: true }),
  extraMeta = EMPTY_EXTRA_META,
  image = `${BASE_URL}/meta-image.png`,
  jsonLd,
  ogDescription,
  ogType = 'website',
  path,
  robots = 'index, follow',
  title,
}: Props): React.Node => {
  const language = useSelector((state) => state.language);

  useEffect(() => {
    const lang = language || Localizer.language || 'fr';
    const normalizedPath = path === '/' ? '' : path;
    const canonicalUrl = `${BASE_URL}/${lang}${normalizedPath}`;
    const xDefaultUrl = `${BASE_URL}/fr${normalizedPath}`;
    const socialDescription = ogDescription || description;
    const defaultTitle = Localizer.localize('seo.default_title', { skipNbsp: true });
    const localTitle = title ? `${title} | Egon Paris` : defaultTitle;

    document.title = localTitle;

    const cleanups = [
      updateMetaTag('name', 'title', localTitle),
      updateMetaTag('name', 'description', description),
      updateMetaTag('name', 'robots', robots),
      updateMetaTag('property', 'og:type', ogType),
      updateMetaTag('property', 'og:site_name', 'Egon Paris'),
      updateMetaTag('property', 'og:locale', Localizer.getLocale()),
      updateMetaTag('property', 'og:title', localTitle),
      updateMetaTag('property', 'og:description', socialDescription),
      updateMetaTag('property', 'og:url', canonicalUrl),
      updateMetaTag('property', 'og:image', image),
      updateMetaTag('name', 'twitter:card', 'summary_large_image'),
      updateMetaTag('name', 'twitter:title', localTitle),
      updateMetaTag('name', 'twitter:description', socialDescription),
      updateMetaTag('name', 'twitter:image', image),
      updateLinkTag('rel', 'canonical', canonicalUrl),
      ...SUPPORTED_LANGS.map((l) => updateLinkTag('hreflang', l, `${BASE_URL}/${l}${normalizedPath}`)),
      updateLinkTag('hreflang', 'x-default', xDefaultUrl),
    ];

    if (author) {
      cleanups.push(updateMetaTag('name', 'author', author));
    }

    extraMeta.forEach((tag) => {
      cleanups.push(updateMetaTag(tag.attribute, tag.key, tag.content));
    });

    if (jsonLd) {
      cleanups.push(addJsonLdScript(jsonLd));
    }

    return () => {
      document.title = defaultTitle;
      cleanups.reverse().forEach((cleanup) => cleanup());
    };
  }, [author, description, extraMeta, image, jsonLd, language, ogDescription, ogType, path, robots, title]);

  return null;
};

export default SeoHead;
