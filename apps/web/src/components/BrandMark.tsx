import { ABDA } from '../theme/abdaTheme';

type Props = {
  variant?: 'navy' | 'white';
  height?: number;
};

export function BrandMark({ variant = 'navy', height = 74 }: Props) {
  const src =
    variant === 'white' ? '/branding/abda_logo_white.png' : '/branding/abda_logo.png';
  return (
    <img
      src={src}
      alt="Instituto Abda"
      height={height}
      style={{
        display: 'block',
        height,
        width: 'auto',
        maxWidth: '100%',
        objectFit: 'contain',
        filter: variant === 'navy' ? undefined : undefined,
      }}
    />
  );
}

export function ProductWordmark({ light = false }: { light?: boolean }) {
  return (
    <div>
      <div
        className="abda-accent"
        style={{
          color: light ? ABDA.secondary : ABDA.primary,
          fontSize: 34,
          lineHeight: 1.05,
        }}
      >
        Musicalizar
      </div>
      <div
        style={{
          color: light ? 'rgba(255,255,255,0.72)' : ABDA.muted,
          fontSize: 13,
          fontWeight: 600,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          fontFamily: 'var(--font-display)',
        }}
      >
        Instituto Abda
      </div>
    </div>
  );
}
