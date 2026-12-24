/** Design tokens. Rebuild styles: npx tailwindcss@3.4.19 -i frontend/assets/css/input.css -o frontend/assets/css/styles.css --minify */
module.exports = {
  content: ['./frontend/*.html', './frontend/assets/js/*.js'],
  // Built from status data at run time, so the scanner cannot see them.
  safelist: [{ pattern: /^(tone|fill)-(success|warning|danger|info|muted)$/ }],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#14283F', soft: '#22405F', mist: '#E9EEF4' },
        emerald: { DEFAULT: '#059669', dark: '#047857', mist: '#E7F6F0' },
        canvas: '#F7F9FC',
        surface: '#FFFFFF',
        ink: { DEFAULT: '#172033', soft: '#64748B', mid: '#475569' },
        line: '#E2E8F0',
        success: { DEFAULT: '#16A34A', ink: '#166534', mist: '#E9F8EE' },
        warning: { DEFAULT: '#D97706', ink: '#92400E', mist: '#FEF4E2' },
        danger: { DEFAULT: '#DC2626', ink: '#991B1B', mist: '#FDECEC' },
        info: { DEFAULT: '#2563EB', ink: '#1E40AF', mist: '#EAF1FE' },
        muted: { DEFAULT: '#94A3B8', ink: '#475569', mist: '#EEF2F6' }
      },
      fontFamily: { sans: ['"IBM Plex Sans Arabic"', 'Inter', 'system-ui', 'sans-serif'], latin: ['Inter', '"IBM Plex Sans Arabic"', 'sans-serif'] },
      borderRadius: { field: '12px', card: '16px', panel: '20px' },
      boxShadow: { card: '0 1px 2px rgb(20 40 63 / .05)', lift: '0 12px 32px -12px rgb(20 40 63 / .22)' }
    }
  }
};
