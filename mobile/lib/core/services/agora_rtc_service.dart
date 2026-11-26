import 'dart:async';
import 'package:agora_rtc_engine/agora_rtc_engine.dart';
import 'package:permission_handler/permission_handler.dart';

class AgoraRtcService {
  static final AgoraRtcService _instance = AgoraRtcService._internal();
  factory AgoraRtcService() => _instance;

  RtcEngine? _engine;
  RtcEngine get engine {
    if (_engine == null) {
      throw StateError('Agora engine has not been initialized. Call initialize() first.');
    }
    return _engine!;
  }

  bool _isJoined = false;
  bool get isJoined => _isJoined;

  String? _currentChannelId;
  String? get currentChannelId => _currentChannelId;

  final Set<int> _remoteUids = {};
  Set<int> get remoteUids => Set.unmodifiable(_remoteUids);

  // Callbacks
  Function(int uid)? onUserJoinedCallback;
  Function(int uid, UserOfflineReasonType reason)? onUserOfflineCallback;
  Function(int uid, bool muted)? onUserMuteAudioCallback;
  Function(int uid, bool muted)? onUserMuteVideoCallback;
  Function(ConnectionStateType state, ConnectionChangedReasonType reason)? onConnectionStateChangedCallback;
  Function(List<AudioVolumeInfo> speakers, int totalVolume)? onVolumeIndicatorCallback;
  Function()? onTokenPrivilegeWillExpireCallback;

  AgoraRtcService._internal();

  /// Requests necessary microphone and camera permissions
  Future<bool> requestPermissions({bool requireVideo = true}) async {
    final micStatus = await Permission.microphone.request();
    if (!micStatus.isGranted) return false;

    if (requireVideo) {
      final camStatus = await Permission.camera.request();
      if (!camStatus.isGranted) return false;
    }

    return true;
  }

  /// Initializes the Agora RTC Engine
  Future<void> initialize({required String appId}) async {
    if (_engine != null) return;

    _engine = createAgoraRtcEngine();
    await _engine!.initialize(RtcEngineContext(
      appId: appId,
      channelProfile: ChannelProfileType.channelProfileCommunication,
    ));

    _engine!.registerEventHandler(
      RtcEngineEventHandler(
        onJoinChannelSuccess: (RtcConnection connection, int elapsed) {
          _isJoined = true;
          _currentChannelId = connection.channelId;
        },
        onUserJoined: (RtcConnection connection, int remoteUid, int elapsed) {
          _remoteUids.add(remoteUid);
          onUserJoinedCallback?.call(remoteUid);
        },
        onUserOffline: (RtcConnection connection, int remoteUid, UserOfflineReasonType reason) {
          _remoteUids.remove(remoteUid);
          onUserOfflineCallback?.call(remoteUid, reason);
        },
        onUserMuteAudio: (RtcConnection connection, int remoteUid, bool muted) {
          onUserMuteAudioCallback?.call(remoteUid, muted);
        },
        onUserMuteVideo: (RtcConnection connection, int remoteUid, bool muted) {
          onUserMuteVideoCallback?.call(remoteUid, muted);
        },
        onConnectionStateChanged: (RtcConnection connection, ConnectionStateType state, ConnectionChangedReasonType reason) {
          onConnectionStateChangedCallback?.call(state, reason);
        },
        onAudioVolumeIndication: (RtcConnection connection, List<AudioVolumeInfo> speakers, int totalVolume, int speakerNumber) {
          onVolumeIndicatorCallback?.call(speakers, totalVolume);
        },
        onTokenPrivilegeWillExpire: (RtcConnection connection, String token) {
          onTokenPrivilegeWillExpireCallback?.call();
        },
      ),
    );

    await _engine!.enableAudio();
    await _engine!.enableAudioVolumeIndication(
      interval: 200,
      smooth: 3,
      reportVad: true,
    );
  }

  /// Joins a channel with supplied token, channelName, and UID
  Future<void> join({
    required String channelName,
    required String token,
    required int uid,
    bool withVideo = false,
  }) async {
    _remoteUids.clear();

    if (withVideo) {
      await _engine?.enableVideo();
      await _engine?.startPreview();
    } else {
      await _engine?.disableVideo();
    }

    final options = ChannelMediaOptions(
      clientRoleType: ClientRoleType.clientRoleBroadcaster,
      channelProfile: ChannelProfileType.channelProfileCommunication,
      publishMicrophoneTrack: true,
      publishCameraTrack: withVideo,
      autoSubscribeAudio: true,
      autoSubscribeVideo: withVideo,
    );

    await _engine?.joinChannel(
      token: token,
      channelId: channelName,
      uid: uid,
      options: options,
    );
  }

  Future<void> muteMicrophone(bool mute) async {
    await _engine?.muteLocalAudioStream(mute);
  }

  Future<void> enableVideo(bool enable) async {
    if (enable) {
      await _engine?.enableVideo();
      await _engine?.startPreview();
      await _engine?.muteLocalVideoStream(false);
    } else {
      await _engine?.muteLocalVideoStream(true);
      await _engine?.stopPreview();
    }
  }

  Future<void> switchCamera() async {
    await _engine?.switchCamera();
  }

  Future<void> setSpeakerphone(bool enable) async {
    await _engine?.setEnableSpeakerphone(enable);
  }

  Future<void> renewToken(String newToken) async {
    await _engine?.renewToken(newToken);
  }

  Future<void> leave() async {
    _isJoined = false;
    _remoteUids.clear();
    _currentChannelId = null;
    try {
      await _engine?.stopPreview();
      await _engine?.leaveChannel();
    } catch (_) {}
  }

  Future<void> dispose() async {
    await leave();
    await _engine?.release();
    _engine = null;
  }
}
