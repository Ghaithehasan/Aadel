/** Design tokens for AADEL (عادل) React frontend. */
export default {
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  safelist: [{ pattern: /^(tone|fill)-(success|warning|danger|info|muted)$/ }],
  theme: {
    extend: {
      colors: {
        // Navy = trust and academic clarity (brand, headers, navigation).
        navy: { DEFAULT: '#14283F', deep: '#0F1F33', soft: '#22405F', mist: '#EBF0F6' },
        // Emerald = confirmed / positive; `success` is the same emerald on purpose.
        emerald: { DEFAULT: '#059669', dark: '#047857', mist: '#E6F5EF', light: '#6EE7B7' },
        success: { DEFAULT: '#059669', ink: '#065F46', mist: '#E6F5EF' },
        // Amber = academic review.
        warning: { DEFAULT: '#D97706', ink: '#92400E', mist: '#FDF3E1', line: '#F3D7A4' },
        danger: { DEFAULT: '#DC2626', ink: '#991B1B', mist: '#FCEDED' },
        info: { DEFAULT: '#2563EB', ink: '#1E40AF', mist: '#EAF1FE' },
        muted: { DEFAULT: '#94A3B8', ink: '#475569', mist: '#EEF2F6' },
        // Neutral backgrounds and surfaces.
        canvas: '#F7F9FC',
        surface: '#FFFFFF',
        ink: { DEFAULT: '#172033', soft: '#64748B', mid: '#475569' },
        line: { DEFAULT: '#E2E8F0', strong: '#CBD5E1' }
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'Inter', 'system-ui', 'sans-serif'],
        latin: ['Inter', '"IBM Plex Sans Arabic"', 'sans-serif']
      },
      borderRadius: {
        field: '12px',
        card: '16px',
        panel: '20px'
      },
      boxShadow: {
        card: '0 1px 2px rgb(20 40 63 / .05)',
        hover: '0 8px 24px -12px rgb(20 40 63 / .14)',
        lift: '0 14px 36px -12px rgb(20 40 63 / .22)'
      }
    }
  }
};
