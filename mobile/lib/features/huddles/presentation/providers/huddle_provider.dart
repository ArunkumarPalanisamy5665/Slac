import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/socket_client.dart';
import '../../../../core/services/agora_rtc_service.dart';
import '../../data/models/huddle_session_model.dart';

final huddleProvider = NotifierProvider<HuddleNotifier, HuddleSessionModel?>(HuddleNotifier.new);

class HuddleNotifier extends Notifier<HuddleSessionModel?> {
  final ApiClient _api = ApiClient();
  final SocketClient _socket = SocketClient();
  final AgoraRtcService _agora = AgoraRtcService();

  Timer? _durationTimer;
  StreamSubscription? _subJoined;
  StreamSubscription? _subLeft;
  StreamSubscription? _subEnded;
  StreamSubscription? _subMedia;

  @override
  HuddleSessionModel? build() {
    _initSocketListeners();
    ref.onDispose(() {
      _durationTimer?.cancel();
      _subJoined?.cancel();
      _subLeft?.cancel();
      _subEnded?.cancel();
      _subMedia?.cancel();
      _agora.dispose();
    });
    return null;
  }

  void _initSocketListeners() {
    _subJoined = _socket.onParticipantJoined.listen((data) {
      if (state == null) return;
      final participantJson = data['participant'] as Map<String, dynamic>? ?? data;
      final newParticipant = HuddleParticipantModel.fromJson(participantJson);

      final existingIndex = state!.participants.indexWhere((p) => p.userId == newParticipant.userId);
      List<HuddleParticipantModel> updated;
      if (existingIndex >= 0) {
        updated = List.of(state!.participants)..[existingIndex] = newParticipant;
      } else {
        updated = [...state!.participants, newParticipant];
      }
      state = state!.copyWith(participants: updated);
    });

    _subLeft = _socket.onParticipantLeft.listen((data) {
      if (state == null) return;
      final userId = data['userId']?.toString();
      if (userId != null) {
        final updated = state!.participants.where((p) => p.userId != userId).toList();
        state = state!.copyWith(participants: updated);
      }
    });

    _subEnded = _socket.onHuddleEnded.listen((data) {
      if (state != null && state!.meetingId == data['meetingId']) {
        leaveHuddle(notifyServer: false);
      }
    });

    _subMedia = _socket.onParticipantMedia.listen((data) {
      if (state == null) return;
      final userId = data['userId']?.toString();
      final type = data['type']?.toString();
      final enabled = data['enabled'] == true;

      if (userId != null && type != null) {
        final updated = state!.participants.map((p) {
          if (p.userId == userId) {
            if (type == 'audio') {
              return p.copyWith(isMuted: !enabled);
            } else if (type == 'video') {
              return p.copyWith(isVideoEnabled: enabled);
            } else if (type == 'screen') {
              return p.copyWith(isScreenSharing: enabled);
            }
          }
          return p;
        }).toList();

        state = state!.copyWith(participants: updated);
      }
    });

    // Agora Volume Indication
    _agora.onVolumeIndicatorCallback = (speakers, totalVolume) {
      if (state == null || speakers.isEmpty) return;
      final loudest = speakers.reduce((curr, next) => (curr.volume ?? 0) > (next.volume ?? 0) ? curr : next);
      if ((loudest.volume ?? 0) > 10) {
        final speakerAgoraUid = loudest.uid;
        if (speakerAgoraUid == 0 || speakerAgoraUid == state!.myAgoraUid) {
          // Local speaker
          state = state!.copyWith(activeSpeakerUserId: 'me');
        } else {
          final match = state!.participants.firstWhere(
            (p) => p.agoraUid == speakerAgoraUid,
            orElse: () => HuddleParticipantModel(id: '', userId: '', displayName: ''),
          );
          if (match.userId.isNotEmpty) {
            state = state!.copyWith(activeSpeakerUserId: match.userId);
          }
        }
      }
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

  Future<void> startOrJoinHuddle({
    required String channelId,
    required String workspaceId,
    String? channelTitle,
  }) async {
    final granted = await _agora.requestPermissions(requireVideo: false);
    if (!granted) return;

    try {
      final res = await _api.startOrJoinHuddle(
        channelId: channelId,
        workspaceId: workspaceId,
      );

      final meeting = res['meeting'];
      final agora = res['agora'];
      final rawParticipants = (meeting['participants'] as List?) ?? [];

      final participantsList = rawParticipants
          .map((p) => HuddleParticipantModel.fromJson(Map<String, dynamic>.from(p)))
          .toList();

      state = HuddleSessionModel(
        meetingId: meeting['id'],
        channelId: channelId,
        channelName: meeting['channelName'],
        channelTitle: channelTitle ?? 'Channel Huddle',
        workspaceId: workspaceId,
        hostId: meeting['createdById'] ?? '',
        myAgoraUid: agora['uid'],
        agoraToken: agora['token'],
        isMuted: false,
        isVideoEnabled: false,
        isSpeakerOn: true,
        participants: participantsList,
      );

      _socket.joinChannelRoom(channelId);

      _startTimer();

      await _agora.initialize(appId: agora['appId']);
      await _agora.join(
        channelName: meeting['channelName'],
        token: agora['token'],
        uid: agora['uid'],
        withVideo: false,
      );
    } catch (e) {
      state = null;
      rethrow;
    }
  }

  void _startTimer() {
    _durationTimer?.cancel();
    _durationTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (state != null) {
        state = state!.copyWith(duration: state!.duration + 1);
      }
    });
  }

  Future<void> leaveHuddle({bool notifyServer = true}) async {
    _durationTimer?.cancel();
    _durationTimer = null;

    final meetingId = state?.meetingId;
    final channelId = state?.channelId;

    if (notifyServer && meetingId != null) {
      try {
        await _api.leaveHuddle(meetingId);
      } catch (_) {}
    }

    if (channelId != null) {
      _socket.leaveChannelRoom(channelId);
    }

    await _agora.leave();
    state = null;
  }

  Future<void> toggleMute() async {
    if (state == null) return;
    final nextMuted = !state!.isMuted;
    await _agora.muteMicrophone(nextMuted);
    _socket.emitMediaToggle(
      meetingId: state!.meetingId,
      channelId: state!.channelId,
      type: 'audio',
      enabled: !nextMuted,
    );
    state = state!.copyWith(isMuted: nextMuted);
  }

  Future<void> toggleVideo() async {
    if (state == null) return;
    final nextVideo = !state!.isVideoEnabled;
    await _agora.enableVideo(nextVideo);
    _socket.emitMediaToggle(
      meetingId: state!.meetingId,
      channelId: state!.channelId,
      type: 'video',
      enabled: nextVideo,
    );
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

  void setMinimized(bool isMin) {
    if (state != null) {
      state = state!.copyWith(isMinimized: isMin);
    }
  }
}
