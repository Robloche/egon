/* @flow */

import './ShopConfirmation.scss';
import * as React from 'react';
import Footer from './Footer';
import Header from './Header';
import { Localizer } from '../helpers/localizer';
import SeoHead from './SeoHead';
import { useSelector } from 'react-redux';

const ShopConfirmation = (): React.Node => {
  useSelector((state) => state.language);

  return (
    <div className='page page-shop-confirmation' id='top'>
      <SeoHead path='/shop-confirmation' robots='noindex, nofollow' title={Localizer.localize('seo.title.shop_confirmation', { skipNbsp: true })} />

      <Header />

      <div className='page-shop-confirmation__content'>
        <div>{Localizer.localize('shop_confirmation.thanks')}</div>
      </div>

      <Footer />
    </div>
  );
};

export default ShopConfirmation;
