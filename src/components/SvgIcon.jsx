import React from 'react';
import { ICONS } from '../icons.js';

export default function SvgIcon({ name, html, className = 'w-6 h-6', ...rest }) {
  const markup = html || (name ? ICONS[name] : '') || '';
  if (!markup) return null;
  return (
    <span
      className={`svg-icon-box inline-flex items-center justify-center shrink-0 ${className}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: markup }}
      {...rest}
    />
  );
}
