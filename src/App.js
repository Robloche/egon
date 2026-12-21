/* @flow */

import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AdminDashboard from './components/AdminDashboard';
import BrandFlash from './components/BrandFlash';
import Contact from './components/Contact';
import Creation from './components/Creation';
import EgonEditions from './components/EgonEditions';
import Expertises from './components/Expertises';
import Film from './components/Film';
import Home from './components/Home';
import JoinUs from './components/JoinUs';
import LegalNotice from './components/LegalNotice';
import { Localizer } from './helpers/localizer';
import PrivacyPolicy from './components/PrivacyPolicy';
import Project from './components/Project';
import { Provider } from 'react-redux';
import References from './components/References';
import Shop from './components/Shop';
import ShopConfirmation from './components/ShopConfirmation';
import ShopFlyout from './components/ShopFlyout';
import SplashScreen from './components/SplashScreen';
import appReducer from './redux/reducers';
import { configureStore } from '@reduxjs/toolkit';
import { fetchVersion } from './helpers/version';
import { setVersion } from './redux/actions';

const store = configureStore({ reducer: appReducer });

// Pass dispatch function to Localizer so that it can update store whenever language changes
Localizer.setDispatch(store.dispatch);

// Read version in JSON file (cannot throw error)
fetchVersion().then((v) => store.dispatch(setVersion(v)));

const isBrandFlashHost = window.location.hostname.startsWith('brandflash');

const App = (): React.Node => (
  <Provider store={store}>
    <BrowserRouter>
      {isBrandFlashHost ? (
        <Routes>
          <Route element={<BrandFlash />} path='/' />
          <Route element={<BrandFlash />} path='/:lang' />
          <Route element={<Navigate replace to='/' />} path='*' />
        </Routes>
      ) : (
        <Routes>
          <Route element={<AdminDashboard />} path='/bo-admin-dashboard' />
          <Route element={<BrandFlash />} path='/:lang/brand-flash' />
          <Route element={<BrandFlash />} path='/brand-flash' />
          <Route element={<Contact />} path='/:lang/contact' />
          <Route element={<Contact />} path='/contact' />
          <Route element={<Creation />} path='/:lang/creation' />
          <Route element={<Creation />} path='/creation' />
          <Route element={<Project />} path='/:lang/projects/:name' />
          <Route element={<Project />} path='/projects/:name' />
          <Route element={<EgonEditions />} path='/:lang/egon-editions' />
          <Route element={<EgonEditions />} path='/egon-editions' />
          <Route element={<Expertises />} path='/:lang/expertises' />
          <Route element={<Expertises />} path='/expertises' />
          <Route element={<Home />} path='/:lang/home' />
          <Route element={<Home />} path='/home' />
          <Route element={<JoinUs />} path='/:lang/join-us' />
          <Route element={<JoinUs />} path='/join-us' />
          <Route element={<LegalNotice />} path='/:lang/legal-notice' />
          <Route element={<LegalNotice />} path='/legal-notice' />
          <Route element={<PrivacyPolicy />} path='/:lang/privacy-policy' />
          <Route element={<PrivacyPolicy />} path='/privacy-policy' />
          <Route element={<References />} exact path='/:lang/references' />
          <Route element={<References />} path='/references' />
          <Route element={<SplashScreen />} exact path='/:lang/splash-screen' />
          <Route element={<SplashScreen />} path='/splash-screen' />
          <Route element={<Shop />} exact path='/:lang/shop' />
          <Route element={<Shop />} exact path='/shop' />
          <Route element={<ShopConfirmation />} exact path='/:lang/shop-confirmation' />
          <Route element={<ShopConfirmation />} exact path='/shop-confirmation' />
          <Route element={<Film />} exact path='/:lang' />
          <Route element={<Film />} exact path='/' />
        </Routes>
      )}
      <ShopFlyout />
    </BrowserRouter>
  </Provider>
);

export default App;
