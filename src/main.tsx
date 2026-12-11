import React from 'react';
import ReactDOM from 'react-dom/client';
import './theme.css';
import './index.css';
import './motion/motion.css';
import App from './App';
import { installPressSquash } from './motion/press';

installPressSquash();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
