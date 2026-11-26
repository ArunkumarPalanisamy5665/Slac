import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/socket_client.dart';
import '../../../../core/services/agora_rtc_service.dart';
import '../../data/models/call_session_model.dart';

final callProvider = NotifierProvider<CallNotifier, CallSessionModel?>(CallNotifier.new);

class CallNotifier extends Notifier<CallSessionModel?> {
  final ApiClient _api = ApiClient();
  final SocketClient _socket = SocketClient();
  final AgoraRtcService _agora = AgoraRtcService();

  Timer? _durationTimer;
  StreamSubscription? _subAnswer;
  StreamSubscription? _subEnd;
  StreamSubscription? _subReject;

  @override
  CallSessionModel? build() {
    _initSocketListeners();
    ref.onDispose(() {
      _durationTimer?.cancel();
      _subAnswer?.cancel();
      _subEnd?.cancel();
      _subReject?.cancel();
      _agora.dispose();
    });
    return null;
  }

  void _initSocketListeners() {
    _subAnswer = _socket.onCallAnswered.listen((data) {
      if (state != null) {
        state = state!.copyWith(status: CallStatus.connected);
        _startTimer();
      }
    });

    _subEnd = _socket.onCallEnded.listen((data) {
      hangup(notifyServer: false);
    });

    _subReject = _socket.onCallRejected.listen((data) {
      state = state?.copyWith(status: CallStatus.rejected);
      Future.delayed(const Duration(seconds: 2), () {
        hangup(notifyServer: false);
      });
    });

    // Agora callbacks
    _agora.onUserJoinedCallback = (uid) {
      if (state != null) {
        state = state!.copyWith(status: CallStatus.connected);
        _startTimer();
      }
    };

    _agora.onUserOfflineCallback = (uid, reason) {
      hangup(notifyServer: false);
    };

    _agora.onTokenPrivilegeWillExpireCallback = () async {
      if (state != null) {
        try {
          final res = await _api.getAgoraToken(channelName: state!.channelName);
          final newToken = res['token'];
          if (newToken != null) {
            await _agora.renewToken(newToken);
          }
        } catch (_) {}
      }
    };
  }

  void _startTimer() {
    _durationTimer?.cancel();
    _durationTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (state != null && state!.status == CallStatus.connected) {
        state = state!.copyWith(duration: state!.duration + 1);
      }
    });
  }

  /// Initiates an outgoing call
  Future<void> initiateCall({
    required String receiverId,
    required String receiverName,
    String? conversationId,
    bool isVideo = false,
  }) async {
    final granted = await _agora.requestPermissions(requireVideo: isVideo);
    if (!granted) return;

    try {
      final res = await _api.initiateCall(
        receiverId: receiverId,
        conversationId: conversationId,
        callType: isVideo ? 'VIDEO' : 'AUDIO',
      );

      final call = res['call'];
      final agora = res['agora'];

      state = CallSessionModel(
        callId: call['id'],
        conversationId: conversationId,
        callerId: call['callerId'],
        callerName: receiverName, // Display partner's name
        receiverId: receiverId,
        channelName: agora['channelName'],
        isVideo: isVideo,
        token: agora['token'],
        uid: agora['uid'],
        status: CallStatus.ringing,
      );

      await _agora.initialize(appId: agora['appId']);
      await _agora.join(
        channelName: agora['channelName'],
        token: agora['token'],
        uid: agora['uid'],
        withVideo: isVideo,
      );
    } catch (err) {
      state = null;
      rethrow;
    }
  }

  /// Accepts an incoming call
  Future<void> acceptCall(Map<String, dynamic> incomingData) async {
    final callId = incomingData['callId'];
    final isVideo = incomingData['isVideo'] ?? false;

    final granted = await _agora.requestPermissions(requireVideo: isVideo);
    if (!granted) {
      await rejectCall(callId);
      return;
    }

    try {
      final res = await _api.acceptCall(callId);
      final call = res['call'];
      final agora = res['agora'];

      state = CallSessionModel(
        callId: callId,
        conversationId: call['conversationId'],
        callerId: call['callerId'],
        callerName: incomingData['callerName'] ?? 'Teammate',
        callerAvatar: incomingData['callerAvatar'],
        receiverId: call['receiverId'],
        channelName: agora['channelName'],
        isVideo: isVideo,
        token: agora['token'],
        uid: agora['uid'],
        status: CallStatus.connected,
      );

      _startTimer();

      await _agora.initialize(appId: agora['appId']);
      await _agora.join(
        channelName: agora['channelName'],
        token: agora['token'],
        uid: agora['uid'],
        withVideo: isVideo,
      );
    } catch (err) {
      state = null;
      rethrow;
    }
  }

  /// Rejects an incoming call
  Future<void> rejectCall(String callId) async {
    try {
      await _api.rejectCall(callId);
    } catch (_) {}
    state = null;
  }

  /// Ends current active call
  Future<void> hangup({bool notifyServer = true}) async {
    _durationTimer?.cancel();
    _durationTimer = null;

    final currentCallId = state?.callId;
    if (notifyServer && currentCallId != null) {
      try {
        await _api.endCall(currentCallId);
      } catch (_) {}
    }

    await _agora.leave();
    state = null;
  }

  Future<void> toggleMute() async {
    if (state == null) return;
    final nextMuted = !state!.isMuted;
    await _agora.muteMicrophone(nextMuted);
    state = state!.copyWith(isMuted: nextMuted);
  }

  Future<void> toggleVideo() async {
    if (state == null) return;
    final nextVideo = !state!.isVideoEnabled;
    await _agora.enableVideo(nextVideo);
    state = state!.copyWith(isVideoEnabled: nextVideo);
  }

  Future<void> switchCamera() async {
    await _agora.switchCamera();
  }

  Future<void> toggleSpeaker() async {
    if (state == null) return;
    final nextSpeaker = !state!.isSpeakerOn;
    await _agora.setSpeakerphone(nextSpeaker);
    state = state!.copyWith(isSpeakerOn: nextSpeaker);
  }
}
