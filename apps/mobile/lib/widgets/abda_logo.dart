import 'package:flutter/material.dart';

enum AbdaLogoVariant {
  /// Wordmark oficial (navy, fundo transparente) — https://institutoabda.com.br
  mark,

  /// Wordmark branco para fundos escuros.
  markWhite,

  /// Ícone quadrado (navy + wordmark branco) para favicon/nav compacta.
  icon,
}

/// Logo institucional Instituto ABDA.
class AbdaLogo extends StatelessWidget {
  const AbdaLogo({
    super.key,
    this.size = 48,
    this.variant = AbdaLogoVariant.mark,
    this.borderRadius,
  });

  final double size;
  final AbdaLogoVariant variant;
  final BorderRadius? borderRadius;

  static const markPath = 'assets/branding/abda_logo.png';
  static const markWhitePath = 'assets/branding/abda_logo_white.png';
  static const iconPath = 'assets/branding/abda_icon.png';

  String get _asset => switch (variant) {
        AbdaLogoVariant.mark => markPath,
        AbdaLogoVariant.markWhite => markWhitePath,
        AbdaLogoVariant.icon => iconPath,
      };

  @override
  Widget build(BuildContext context) {
    final isIcon = variant == AbdaLogoVariant.icon;
    final child = Image.asset(
      _asset,
      width: size,
      height: size,
      fit: isIcon ? BoxFit.cover : BoxFit.contain,
      filterQuality: FilterQuality.medium,
      semanticLabel: 'Logo Instituto ABDA',
    );

    if (!isIcon) return child;

    final radius = borderRadius ?? BorderRadius.circular(size * 0.22);
    return ClipRRect(borderRadius: radius, child: child);
  }
}
