import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class SocketClient {
  static final SocketClient _instance = SocketClient._internal();
  factory SocketClient() => _instance;

  io.Socket? _socket;
  bool get isConnected => _socket?.connected ?? false;

  final _incomingCallController = StreamController<Map<String, dynamic>>.broadcast();
  final _callAnsweredController = StreamController<Map<String, dynamic>>.broadcast();
  final _callRejectedController = StreamController<Map<String, dynamic>>.broadcast();
  final _callEndedController = StreamController<Map<String, dynamic>>.broadcast();

  final _huddleStartedController = StreamController<Map<String, dynamic>>.broadcast();
  final _participantJoinedController = StreamController<Map<String, dynamic>>.broadcast();
  final _participantLeftController = StreamController<Map<String, dynamic>>.broadcast();
  final _huddleEndedController = StreamController<Map<String, dynamic>>.broadcast();
  final _participantMediaController = StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get onIncomingCall => _incomingCallController.stream;
  Stream<Map<String, dynamic>> get onCallAnswered => _callAnsweredController.stream;
  Stream<Map<String, dynamic>> get onCallRejected => _callRejectedController.stream;
  Stream<Map<String, dynamic>> get onCallEnded => _callEndedController.stream;

  Stream<Map<String, dynamic>> get onHuddleStarted => _huddleStartedController.stream;
  Stream<Map<String, dynamic>> get onParticipantJoined => _participantJoinedController.stream;
  Stream<Map<String, dynamic>> get onParticipantLeft => _participantLeftController.stream;
  Stream<Map<String, dynamic>> get onHuddleEnded => _huddleEndedController.stream;
  Stream<Map<String, dynamic>> get onParticipantMedia => _participantMediaController.stream;

  SocketClient._internal();

  static String get defaultSocketUrl {
    if (Platform.isAndroid) {
      return 'http://10.0.2.2:3000';
    }
    return 'http://localhost:3000';
  }

  void connect(String token, [String? socketUrl]) {
    if (_socket != null && _socket!.connected) return;

    final url = socketUrl ?? defaultSocketUrl;
    _socket = io.io(
      url,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .setAuth({'token': token})
          .enableAutoConnect()
          .build(),
    );

    _socket!.onConnect((_) {
      debugPrint('[SocketClient] Connected to backend gateway');
    });

    _socket!.onDisconnect((_) {
      debugPrint('[SocketClient] Disconnected from gateway');
    });

    // 1-on-1 Call Events
    _socket!.on('call:incoming', (data) {
      if (data is Map) _incomingCallController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('call:answered', (data) {
      if (data is Map) _callAnsweredController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('call:rejected', (data) {
      if (data is Map) _callRejectedController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('call:ended', (data) {
      if (data is Map) _callEndedController.add(Map<String, dynamic>.from(data));
    });

    // Huddle Signaling Events
    _socket!.on('meeting:huddle-started', (data) {
      if (data is Map) _huddleStartedController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('meeting:participant-joined', (data) {
      if (data is Map) _participantJoinedController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('meeting:participant-left', (data) {
      if (data is Map) _participantLeftController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('meeting:huddle-ended', (data) {
      if (data is Map) _huddleEndedController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('meeting:participant-media', (data) {
      if (data is Map) _participantMediaController.add(Map<String, dynamic>.from(data));
    });
  }

  void joinChannelRoom(String channelId) {
    _socket?.emit('channel:join', {'channelId': channelId});
  }

  void leaveChannelRoom(String channelId) {
    _socket?.emit('channel:leave', {'channelId': channelId});
  }

  void emitMediaToggle({
    required String meetingId,
    required String channelId,
    required String type,
    required bool enabled,
  }) {
    _socket?.emit('meeting:media-toggle', {
      'meetingId': meetingId,
      'channelId': channelId,
      'type': type,
      'enabled': enabled,
    });
  }

  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }
}
