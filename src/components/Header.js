/* @flow */

import './Header.scss';
import * as React from 'react';
import { HashLink } from 'react-router-hash-link';
import Menu from './Menu';
import logo from '../assets/svg/logo.svg';

const Header = (): React.Node => (
  <div className='header'>
    <HashLink to='/home#carousel-manifest'>
      <img alt='Logo Egon Paris' draggable={false} src={logo} />
    </HashLink>
    <Menu />
  </div>
);

export default Header;
