import 'dart:convert';
import 'package:http/http.dart' as http;

class ApiClient {
  ApiClient({
    // Browser (nginx): /api/v1 · native/desktop: http://localhost:3000/api/v1
    this.baseUrl = const String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: '/api/v1',
    ),
  });

  final String baseUrl;
  String? accessToken;
  Map<String, dynamic>? user;

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Uri _uri(String path) {
    final combined = '$baseUrl$path';
    final parsed = Uri.parse(combined);
    if (parsed.hasScheme) return parsed;
    // Browser: resolve against current origin (nginx em :8080)
    return Uri.parse('${Uri.base.origin}$combined');
  }

  Future<Map<String, dynamic>> _json(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final uri = _uri(path);
    late http.Response res;
    final encoded = body == null ? null : jsonEncode(body);
    switch (method) {
      case 'GET':
        res = await http.get(uri, headers: _headers);
      case 'POST':
        res = await http.post(uri, headers: _headers, body: encoded);
      case 'PATCH':
        res = await http.patch(uri, headers: _headers, body: encoded);
      default:
        throw Exception('Método não suportado');
    }
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception(_errorMessage(res));
    }
    if (res.body.isEmpty) return {};
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  String _errorMessage(http.Response res) {
    try {
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      final err = body['error'] as Map<String, dynamic>?;
      return err?['message']?.toString() ?? 'Erro ${res.statusCode}';
    } catch (_) {
      return 'Erro ${res.statusCode}';
    }
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final body = await _json('POST', '/auth/login', body: {
      'email': email,
      'password': password,
    });
    final data = body['data'] as Map<String, dynamic>;
    accessToken = data['accessToken'] as String;
    user = data['user'] as Map<String, dynamic>;
    return data;
  }

  void logout() {
    accessToken = null;
    user = null;
  }

  String get role => user?['role']?.toString() ?? '';

  bool get isCoordinator => role == 'COORDINATOR';
  bool get isTeacherRole => role == 'TEACHER';
  /// Compat: papel TEACHER (não confundir com [hasTeacherProfile]).
  bool get isTeacher => isTeacherRole;
  bool get isSystemAnalyst => role == 'SYSTEM_ANALYST';
  bool get isStaff => isCoordinator || isSystemAnalyst;

  /// Perfil docente (Teacher) ortogonal ao papel RBAC.
  bool get hasTeacherProfile => user?['isTeacher'] == true;

  String get roleLabel {
    switch (role) {
      case 'COORDINATOR':
        return 'Coordenador';
      case 'TEACHER':
        return 'Professor';
      case 'SYSTEM_ANALYST':
        return 'Analista de Sistemas';
      default:
        return role.isEmpty ? 'Usuário' : role;
    }
  }

  Future<List<dynamic>> listTeachers() async {
    final body = await _json('GET', '/teachers');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createTeacher(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/teachers', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> attachTeacher(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/teachers/attach', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> updateTeacher(
    String id,
    Map<String, dynamic> payload,
  ) async {
    final body = await _json('PATCH', '/teachers/$id', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listClassGroups() async {
    final body = await _json('GET', '/class-groups');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createClassGroup({
    required String name,
    String? instrumentOrSubject,
    String? teacherId,
  }) async {
    final body = await _json('POST', '/class-groups', body: {
      'name': name,
      if (instrumentOrSubject != null) 'instrumentOrSubject': instrumentOrSubject,
      if (teacherId != null) 'teacherId': teacherId,
    });
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listUsers() async {
    final body = await _json('GET', '/users');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createStaffUser(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/users', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> updateUser(
    String id,
    Map<String, dynamic> payload,
  ) async {
    final body = await _json('PATCH', '/users/$id', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listStudents() async {
    final body = await _json('GET', '/students');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createStudent(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/students', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> updateStudent(
    String id,
    Map<String, dynamic> payload,
  ) async {
    final body = await _json('PATCH', '/students/$id', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listEnrollments(String classGroupId) async {
    final body = await _json('GET', '/class-groups/$classGroupId/enrollments');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> enroll({
    required String classGroupId,
    required String studentId,
    required String enrolledAt,
  }) async {
    final body = await _json(
      'POST',
      '/class-groups/$classGroupId/enrollments',
      body: {'studentId': studentId, 'enrolledAt': enrolledAt},
    );
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listAttendance(
    String classGroupId, {
    String? from,
    String? to,
  }) async {
    final params = <String, String>{};
    if (from != null) params['from'] = from;
    if (to != null) params['to'] = to;
    final q = params.isEmpty
        ? ''
        : '?${params.entries.map((e) => '${e.key}=${Uri.encodeQueryComponent(e.value)}').join('&')}';
    final body =
        await _json('GET', '/class-groups/$classGroupId/attendance-sessions$q');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createAttendance({
    required String classGroupId,
    required String sessionDate,
    required List<Map<String, String>> records,
    String? notes,
  }) async {
    final payload = <String, dynamic>{
      'sessionDate': sessionDate,
      'records': records,
    };
    if (notes != null && notes.trim().isNotEmpty) {
      payload['notes'] = notes.trim();
    }
    final body = await _json(
      'POST',
      '/class-groups/$classGroupId/attendance-sessions',
      body: payload,
    );
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> listAssessments({String? studentId}) async {
    final q = studentId == null ? '' : '?studentId=$studentId';
    final body = await _json('GET', '/assessments$q');
    return body['data'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> createAssessment(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/assessments', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> createNotice(Map<String, dynamic> payload) async {
    final body = await _json('POST', '/notices', body: payload);
    return body['data'] as Map<String, dynamic>;
  }

  Future<List<dynamic>> noticeJobs(String noticeId) async {
    final body = await _json('GET', '/notices/$noticeId/jobs');
    return body['data'] as List<dynamic>;
  }
}
