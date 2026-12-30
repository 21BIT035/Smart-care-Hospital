import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import '@fontsource-variable/inter/index.css';
import './style.css';
import App from './App';
createRoot(document.getElementById('root')).render(
  <ConfigProvider
    theme={{
      token: { fontFamily: 'Inter Variable, sans-serif', colorPrimary: '#255bdb', borderRadius: 10 },
    }}
  >
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </ConfigProvider>,
);
