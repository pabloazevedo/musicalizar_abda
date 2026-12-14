import 'package:flutter/material.dart';
import 'services/api_client.dart';
import 'screens/login_screen.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MusicalizarAbdaApp());
}

class MusicalizarAbdaApp extends StatelessWidget {
  const MusicalizarAbdaApp({super.key});

  @override
  Widget build(BuildContext context) {
    final api = ApiClient();
    return MaterialApp(
      title: 'Musicalizar - Abda',
      debugShowCheckedModeBanner: false,
      theme: buildMusicalizarTheme(),
      home: LoginScreen(api: api),
    );
  }
}
