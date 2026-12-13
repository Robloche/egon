/* @flow */
import './Project.scss';

import './ProjectEutopiaEstates.scss';
import * as React from 'react';
import { useCallback, useState } from 'react';
import Bullet from './Bullet';
import LocalizedTrans from './LocalizedTrans';
import { Localizer } from '../helpers/localizer';
import carousel11200 from '../assets/images/projects/eutopia-estates/carousel-1_1200.png';
import carousel11700 from '../assets/images/projects/eutopia-estates/carousel-1_1700.png';
import carousel1400 from '../assets/images/projects/eutopia-estates/carousel-1_400.png';
import carousel1800 from '../assets/images/projects/eutopia-estates/carousel-1_800.png';
import carousel21200 from '../assets/images/projects/eutopia-estates/carousel-2_1200.png';
import carousel21700 from '../assets/images/projects/eutopia-estates/carousel-2_1700.png';
import carousel2400 from '../assets/images/projects/eutopia-estates/carousel-2_400.png';
import carousel2800 from '../assets/images/projects/eutopia-estates/carousel-2_800.png';
import carousel31200 from '../assets/images/projects/eutopia-estates/carousel-3_1200.png';
import carousel31700 from '../assets/images/projects/eutopia-estates/carousel-3_1700.png';
import carousel3400 from '../assets/images/projects/eutopia-estates/carousel-3_400.png';
import carousel3800 from '../assets/images/projects/eutopia-estates/carousel-3_800.png';
import carousel41200 from '../assets/images/projects/eutopia-estates/carousel-4_1200.png';
import carousel41700 from '../assets/images/projects/eutopia-estates/carousel-4_1700.png';
import carousel4400 from '../assets/images/projects/eutopia-estates/carousel-4_400.png';
import carousel4800 from '../assets/images/projects/eutopia-estates/carousel-4_800.png';
import carousel51200 from '../assets/images/projects/eutopia-estates/carousel-5_1200.png';
import carousel51700 from '../assets/images/projects/eutopia-estates/carousel-5_1700.png';
import carousel5400 from '../assets/images/projects/eutopia-estates/carousel-5_400.png';
import carousel5800 from '../assets/images/projects/eutopia-estates/carousel-5_800.png';
import carousel61200 from '../assets/images/projects/eutopia-estates/carousel-6_1200.png';
import carousel61700 from '../assets/images/projects/eutopia-estates/carousel-6_1700.png';
import carousel6400 from '../assets/images/projects/eutopia-estates/carousel-6_400.png';
import carousel6800 from '../assets/images/projects/eutopia-estates/carousel-6_800.png';
import carousel71200 from '../assets/images/projects/eutopia-estates/carousel-7_1200.png';
import carousel71700 from '../assets/images/projects/eutopia-estates/carousel-7_1700.png';
import carousel7400 from '../assets/images/projects/eutopia-estates/carousel-7_400.png';
import carousel7800 from '../assets/images/projects/eutopia-estates/carousel-7_800.png';
import clsx from 'clsx';
import coffret1400 from '../assets/images/projects/eutopia-estates/coffret-1_400.png';
import coffret1600 from '../assets/images/projects/eutopia-estates/coffret-1_600.png';
import coffret2400 from '../assets/images/projects/eutopia-estates/coffret-2_400.png';
import coffret2600 from '../assets/images/projects/eutopia-estates/coffret-2_600.png';
import collage1200 from '../assets/images/projects/eutopia-estates/collage_1200.png';
import collage1672 from '../assets/images/projects/eutopia-estates/collage_1672.png';
import collage400 from '../assets/images/projects/eutopia-estates/collage_400.png';
import collage800 from '../assets/images/projects/eutopia-estates/collage_800.png';
import mac1160 from '../assets/images/projects/eutopia-estates/mac_1160.png';
import mac400 from '../assets/images/projects/eutopia-estates/mac_400.png';
import mac800 from '../assets/images/projects/eutopia-estates/mac_800.png';
import missions1400 from '../assets/images/projects/eutopia-estates/missions-1_400.png';
import missions2400 from '../assets/images/projects/eutopia-estates/missions-2_400.png';
import missions3400 from '../assets/images/projects/eutopia-estates/missions-3_400.png';
import photo1400 from '../assets/images/projects/eutopia-estates/photo-1_400.png';
import photo2400 from '../assets/images/projects/eutopia-estates/photo-2_400.png';
import photo3400 from '../assets/images/projects/eutopia-estates/photo-3_400.png';
import photo4400 from '../assets/images/projects/eutopia-estates/photo-4_400.png';
import photo5400 from '../assets/images/projects/eutopia-estates/photo-5_400.png';
import photo6400 from '../assets/images/projects/eutopia-estates/photo-6_400.png';
import { useSelector } from 'react-redux';

const CAROUSEL_IMAGES = [
  { key: 'carousel1', width1200: carousel11200, width1700: carousel11700, width400: carousel1400, width800: carousel1800 },
  { key: 'carousel2', width1200: carousel21200, width1700: carousel21700, width400: carousel2400, width800: carousel2800 },
  { key: 'carousel3', width1200: carousel31200, width1700: carousel31700, width400: carousel3400, width800: carousel3800 },
  { key: 'carousel4', width1200: carousel41200, width1700: carousel41700, width400: carousel4400, width800: carousel4800 },
  { key: 'carousel5', width1200: carousel51200, width1700: carousel51700, width400: carousel5400, width800: carousel5800 },
  { key: 'carousel6', width1200: carousel61200, width1700: carousel61700, width400: carousel6400, width800: carousel6800 },
  { key: 'carousel7', width1200: carousel71200, width1700: carousel71700, width400: carousel7400, width800: carousel7800 },
];

const renderHeader = () => (
  <div className='page-project__header'>
    <div className='project__introduction'>
      <div className='project__title'>{Localizer.localize('references.projects.eutopia_estates.title')}</div>
      <div className='project__description-huge'>{Localizer.localize('references.projects.eutopia_estates.subtitle')}</div>
      <div>{Localizer.localize('references.projects.eutopia_estates.introduction')}</div>
    </div>
  </div>
);

const renderMissions = () => (
  <div className='project__missions'>
    <div className='missions__title'>{Localizer.localize('references.projects.eutopia_estates.missions_title')}</div>
    <div>{Localizer.localize('references.projects.eutopia_estates.missions_description')}</div>
  </div>
);

const renderMissionShots = () => (
  <div className='project__mission-shots'>
    <img alt='' sizes='400px' src={missions1400} srcSet={`${missions1400} 400w`} />
    <img alt='' sizes='400px' src={missions2400} srcSet={`${missions2400} 400w`} />
    <img alt='' sizes='400px' src={missions3400} srcSet={`${missions3400} 400w`} />
  </div>
);

const renderName = () => (
  <div className='project__name'>
    <div className='name__title'>{Localizer.localize('references.projects.eutopia_estates.name_title')}</div>
    <LocalizedTrans keyName='references.projects.eutopia_estates.name_description' />
  </div>
);

const renderWebsite = () => (
  <div className='project__website'>
    <div className='website__title'>{Localizer.localize('references.projects.eutopia_estates.website_title')}</div>
    <div className='website__conception'>{Localizer.localize('references.projects.eutopia_estates.website_conception')}</div>
    <a href='https://www.eutopia-estates.com/' rel='noopener noreferrer' target='_blank'>
      https://www.eutopia-estates.com
    </a>
  </div>
);

const renderPhotos = () => (
  <div className='project__photos'>
    {[photo1400, photo2400, photo3400, photo4400, photo5400, photo6400].map((photo) => (
      <img alt='' key={photo} sizes='400px' src={photo} srcSet={`${photo} 400w`} />
    ))}
  </div>
);

const renderCredits = () => (
  <div className='project__credits'>
    {/* eslint-disable no-magic-numbers */}
    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
      <span key={i}>{Localizer.localize(`references.projects.eutopia_estates.credits${i}`)}</span>
    ))}
    {/* eslint-enable no-magic-numbers */}
  </div>
);

const ProjectEutopiaEstates = (): React.Node => {
  useSelector((state) => state.language);

  const [visibleCarouselIndex, setVisibleCarouselIndex] = useState(0);

  const handleCarouselBulletOnClick = useCallback((index: number) => {
    setVisibleCarouselIndex(index);
  }, []);

  return (
    <>
      {renderHeader()}
      <div className='project__carousel-wrapper'>
        <div className='project__carousel'>
          {CAROUSEL_IMAGES.map(({ key, width1200, width1700, width400, width800 }, i) => (
            <img
              alt=''
              className={clsx('project__carousel-image', visibleCarouselIndex === i && 'visible')}
              key={key}
              sizes='(max-width: 400px) 400px, (max-width: 800px) 800px, (max-width: 1200px) 1200px, 1700px'
              src={width1700}
              srcSet={`${width400} 400w, ${width800} 800w, ${width1200} 1200w, ${width1700} 1700w`}
            />
          ))}
        </div>
        <div className='project__bullets'>
          {CAROUSEL_IMAGES.map(({ key }, index) => (
            <Bullet index={index} isFull={index === visibleCarouselIndex} isLight={false} key={`carousel-bullet-${key}`} onClick={handleCarouselBulletOnClick} />
          ))}
        </div>
      </div>
      {renderMissions()}
      {renderMissionShots()}
      {renderName()}
      <div className='project__quote'>{Localizer.localize('references.projects.eutopia_estates.quote')}</div>
      {renderPhotos()}
      {renderWebsite()}
      <img alt='' className='project__image-full-width' sizes='(max-width: 400px) 400px, (max-width: 800px) 800px, 1160px' src={mac1160} srcSet={`${mac400} 400w, ${mac800} 800w, ${mac1160} 1160w`} />
      <div className='project__website-description'>{Localizer.localize('references.projects.eutopia_estates.website_description')}</div>
      <img
        alt=''
        className='project__image-full-width'
        sizes='(max-width: 400px) 400px, (max-width: 800px) 800px, (max-width: 1200px) 1200px, 1672px'
        src={collage1672}
        srcSet={`${collage400} 400w, ${collage800} 800w, ${collage1200} 1200w, ${collage1672} 1672w`}
      />
      {renderCredits()}
      <div className='project__final-shots'>
        <img alt='' sizes='(max-width: 400px) 400px, 600px' src={coffret1600} srcSet={`${coffret1400} 400w, ${coffret1600} 600w`} />
        <img alt='' sizes='(max-width: 400px) 400px, 600px' src={coffret2600} srcSet={`${coffret2400} 400w, ${coffret2600} 600w`} />
      </div>
    </>
  );
};

export default ProjectEutopiaEstates;
