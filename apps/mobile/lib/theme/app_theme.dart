import 'package:flutter/material.dart';

/// Paleta institucional Instituto ABDA (https://institutoabda.com.br).
abstract final class AbdaColors {
  static const primary = Color(0xFF354463);
  static const secondary = Color(0xFFFAC033);
  static const tertiary = Color(0xFF0B8A41);
  static const surface = Color(0xFFF8FAFC);
  static const surfaceLow = Color(0xFFF3F5F7);
  static const outline = Color(0xFFE2E3E7);
  static const muted = Color(0xFF5F6B85);
  static const onPrimary = Color(0xFFFFFFFF);
  static const onSecondary = Color(0xFF2A2A2A);
}

/// Musicalizar - Abda — Material Design 3 alinhado à marca Instituto ABDA.
ThemeData buildMusicalizarTheme() {
  final scheme = ColorScheme(
    brightness: Brightness.light,
    primary: AbdaColors.primary,
    onPrimary: AbdaColors.onPrimary,
    primaryContainer: const Color(0xFFDCE2F0),
    onPrimaryContainer: AbdaColors.primary,
    secondary: AbdaColors.secondary,
    onSecondary: AbdaColors.onSecondary,
    secondaryContainer: const Color(0xFFFFF0C2),
    onSecondaryContainer: const Color(0xFF4A3A00),
    tertiary: AbdaColors.tertiary,
    onTertiary: AbdaColors.onPrimary,
    tertiaryContainer: const Color(0xFFC1F7D5),
    onTertiaryContainer: const Color(0xFF063B1C),
    error: const Color(0xFFDC554A),
    onError: AbdaColors.onPrimary,
    errorContainer: const Color(0xFFF5CCC9),
    onErrorContainer: const Color(0xFF8C0000),
    surface: AbdaColors.surface,
    onSurface: AbdaColors.primary,
    surfaceContainerHighest: const Color(0xFFECEEF0),
    surfaceContainerHigh: const Color(0xFFF0F2F5),
    surfaceContainer: AbdaColors.surfaceLow,
    surfaceContainerLow: const Color(0xFFF9FAFB),
    surfaceContainerLowest: const Color(0xFFFFFFFF),
    onSurfaceVariant: AbdaColors.muted,
    outline: const Color(0xFFB8BEC9),
    outlineVariant: const Color(0xFFD2D3D9),
    shadow: const Color(0xFF000000),
    scrim: const Color(0xFF000000),
    inverseSurface: AbdaColors.primary,
    onInverseSurface: AbdaColors.onPrimary,
    inversePrimary: AbdaColors.secondary,
  );

  final shape12 = RoundedRectangleBorder(borderRadius: BorderRadius.circular(12));
  final shape16 = RoundedRectangleBorder(borderRadius: BorderRadius.circular(16));

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    visualDensity: VisualDensity.standard,
    scaffoldBackgroundColor: scheme.surface,
    typography: Typography.material2021(platform: TargetPlatform.android),
    appBarTheme: AppBarTheme(
      centerTitle: false,
      backgroundColor: scheme.surface,
      foregroundColor: scheme.onSurface,
      elevation: 0,
      scrolledUnderElevation: 1,
      surfaceTintColor: scheme.surface,
      titleTextStyle: TextStyle(
        color: scheme.onSurface,
        fontSize: 20,
        fontWeight: FontWeight.w600,
      ),
    ),
    cardTheme: CardThemeData(
      color: scheme.surfaceContainerLowest,
      elevation: 0,
      shape: shape16,
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
    ),
    chipTheme: ChipThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      side: BorderSide(color: scheme.outlineVariant),
      selectedColor: scheme.secondaryContainer,
      checkmarkColor: scheme.onSecondaryContainer,
      labelStyle: TextStyle(color: scheme.onSurface),
      secondaryLabelStyle: TextStyle(color: scheme.onSecondaryContainer),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 0),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surfaceContainerLowest,
      shape: shape16,
      titleTextStyle: TextStyle(
        color: scheme.onSurface,
        fontSize: 22,
        fontWeight: FontWeight.w600,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      indicatorColor: scheme.secondaryContainer,
      elevation: 0,
      height: 72,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: 12,
          fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
          color: selected ? scheme.onSurface : scheme.onSurfaceVariant,
        );
      }),
    ),
    navigationDrawerTheme: NavigationDrawerThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      indicatorColor: scheme.secondaryContainer,
      elevation: 0,
    ),
    navigationRailTheme: NavigationRailThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      indicatorColor: scheme.secondaryContainer,
      selectedIconTheme: IconThemeData(color: scheme.onSecondaryContainer),
      unselectedIconTheme: IconThemeData(color: scheme.onSurfaceVariant),
      selectedLabelTextStyle: TextStyle(
        color: scheme.onSurface,
        fontWeight: FontWeight.w600,
      ),
      unselectedLabelTextStyle: TextStyle(color: scheme.onSurfaceVariant),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: scheme.primary,
      foregroundColor: scheme.onPrimary,
      elevation: 2,
      focusElevation: 3,
      hoverElevation: 3,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      extendedPadding: const EdgeInsets.symmetric(horizontal: 20),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainerLowest,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: scheme.primary, width: 2),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: scheme.error),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: scheme.error, width: 2),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(120, 48),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        shape: shape12,
        textStyle: const TextStyle(fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        shape: shape12,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 40),
        shape: shape12,
      ),
    ),
    listTileTheme: ListTileThemeData(
      shape: shape12,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      iconColor: scheme.onSurfaceVariant,
    ),
    dividerTheme: DividerThemeData(
      color: scheme.outlineVariant.withValues(alpha: 0.6),
      space: 1,
      thickness: 1,
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: shape12,
      backgroundColor: scheme.inverseSurface,
      contentTextStyle: TextStyle(color: scheme.onInverseSurface),
      actionTextColor: scheme.inversePrimary,
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: scheme.primary,
      circularTrackColor: scheme.primaryContainer,
    ),
    searchBarTheme: SearchBarThemeData(
      elevation: const WidgetStatePropertyAll(0),
      backgroundColor: WidgetStatePropertyAll(scheme.surfaceContainerLowest),
      shape: WidgetStatePropertyAll(
        RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: scheme.outlineVariant),
        ),
      ),
      padding: const WidgetStatePropertyAll(
        EdgeInsets.symmetric(horizontal: 12),
      ),
    ),
  );
}
