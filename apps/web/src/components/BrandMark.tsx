import { ABDA } from '../theme/abdaTheme';

type Props = {
  variant?: 'navy' | 'white';
  height?: number;
};

export function BrandMark({ variant = 'navy', height = 36 }: Props) {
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
        className="abda-display"
        style={{
          color: light ? ABDA.secondary : ABDA.primary,
          fontWeight: 700,
          fontSize: 22,
          lineHeight: 1.15,
        }}
      >
        Musicalizar
      </div>
      <div
        style={{
          color: light ? 'rgba(255,255,255,0.72)' : ABDA.muted,
          fontSize: 13,
          fontWeight: 500,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
        }}
      >
        Instituto Abda
      </div>
    </div>
  );
}
