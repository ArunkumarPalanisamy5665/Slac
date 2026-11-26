import 'dart:io';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

class ApiClient {
  static final ApiClient _instance = ApiClient._internal();
  factory ApiClient() => _instance;

  late final Dio _dio;

  // Use 10.0.2.2 for Android emulator, localhost for iOS / desktop
  static String get defaultBaseUrl {
    if (Platform.isAndroid) {
      return 'http://10.0.2.2:3000/api/v1';
    }
    return 'http://localhost:3000/api/v1';
  }

  ApiClient._internal() {
    _dio = Dio(BaseOptions(
      baseUrl: defaultBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 10),
      headers: {'Content-Type': 'application/json'},
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final prefs = await SharedPreferences.getInstance();
        final token = prefs.getString('auth_token');
        if (token != null) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        return handler.next(options);
      },
    ));
  }

  void setBaseUrl(String url) {
    _dio.options.baseUrl = url;
  }

  Future<void> setAuthToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('auth_token', token);
  }

  Future<String?> getAuthToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('auth_token');
  }

  // --- Auth APIs ---
  Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await _dio.post('/auth/login', data: {
      'email': email,
      'password': password,
    });
    final data = res.data['data'] ?? res.data;
    if (data['accessToken'] != null) {
      await setAuthToken(data['accessToken']);
    }
    return data;
  }

  // --- 1-on-1 Call APIs ---
  Future<Map<String, dynamic>> initiateCall({
    required String receiverId,
    String? conversationId,
    String callType = 'AUDIO',
  }) async {
    final body = <String, dynamic>{
      'receiverId': receiverId,
      'callType': callType,
    };
    if (conversationId != null) {
      body['conversationId'] = conversationId;
    }
    final res = await _dio.post('/calls/initiate', data: body);
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> acceptCall(String callId) async {
    final res = await _dio.post('/calls/$callId/accept');
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> rejectCall(String callId, [String reason = 'declined']) async {
    final res = await _dio.post('/calls/$callId/reject', data: {
      'reason': reason,
    });
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> endCall(String callId, [String reason = 'normal_hangup']) async {
    final res = await _dio.post('/calls/$callId/end', data: {
      'reason': reason,
    });
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> getAgoraToken({required String channelName}) async {
    final res = await _dio.post('/calls/agora-token', data: {
      'channelName': channelName,
    });
    return res.data['data'] ?? res.data;
  }

  // --- Channel Huddle APIs ---
  Future<Map<String, dynamic>> startOrJoinHuddle({
    required String channelId,
    required String workspaceId,
  }) async {
    final res = await _dio.post('/calls/meetings/huddle/start', data: {
      'channelId': channelId,
      'workspaceId': workspaceId,
    });
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> leaveHuddle(String meetingId) async {
    final res = await _dio.post('/calls/meetings/huddle/$meetingId/leave');
    return res.data['data'] ?? res.data;
  }

  Future<Map<String, dynamic>> getActiveHuddle(String channelId) async {
    final res = await _dio.get('/calls/meetings/huddle/$channelId');
    return res.data['data'] ?? res.data;
  }
}
