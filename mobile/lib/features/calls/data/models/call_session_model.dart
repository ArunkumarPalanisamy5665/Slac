enum CallStatus {
  idle,
  ringing,
  connecting,
  connected,
  ended,
  rejected,
}

class CallSessionModel {
  final String callId;
  final String? conversationId;
  final String callerId;
  final String callerName;
  final String? callerAvatar;
  final String receiverId;
  final String channelName;
  final bool isVideo;
  final String token;
  final int uid;
  final CallStatus status;
  final int duration;
  final bool isMuted;
  final bool isVideoEnabled;
  final bool isSpeakerOn;

  CallSessionModel({
    required this.callId,
    this.conversationId,
    required this.callerId,
    required this.callerName,
    this.callerAvatar,
    required this.receiverId,
    required this.channelName,
    required this.isVideo,
    required this.token,
    required this.uid,
    this.status = CallStatus.idle,
    this.duration = 0,
    this.isMuted = false,
    bool? isVideoEnabled,
    this.isSpeakerOn = true,
  }) : isVideoEnabled = isVideoEnabled ?? isVideo;

  CallSessionModel copyWith({
    String? callId,
    String? conversationId,
    String? callerId,
    String? callerName,
    String? callerAvatar,
    String? receiverId,
    String? channelName,
    bool? isVideo,
    String? token,
    int? uid,
    CallStatus? status,
    int? duration,
    bool? isMuted,
    bool? isVideoEnabled,
    bool? isSpeakerOn,
  }) {
    return CallSessionModel(
      callId: callId ?? this.callId,
      conversationId: conversationId ?? this.conversationId,
      callerId: callerId ?? this.callerId,
      callerName: callerName ?? this.callerName,
      callerAvatar: callerAvatar ?? this.callerAvatar,
      receiverId: receiverId ?? this.receiverId,
      channelName: channelName ?? this.channelName,
      isVideo: isVideo ?? this.isVideo,
      token: token ?? this.token,
      uid: uid ?? this.uid,
      status: status ?? this.status,
      duration: duration ?? this.duration,
      isMuted: isMuted ?? this.isMuted,
      isVideoEnabled: isVideoEnabled ?? this.isVideoEnabled,
      isSpeakerOn: isSpeakerOn ?? this.isSpeakerOn,
    );
  }
}
