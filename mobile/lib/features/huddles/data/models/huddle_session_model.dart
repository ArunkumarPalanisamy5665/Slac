class HuddleParticipantModel {
  final String id;
  final String userId;
  final String displayName;
  final String? avatarUrl;
  final String role; // 'HOST' | 'PARTICIPANT'
  final bool isMuted;
  final bool isVideoEnabled;
  final bool isScreenSharing;
  final bool isSpeaking;
  final int? agoraUid;

  HuddleParticipantModel({
    required this.id,
    required this.userId,
    required this.displayName,
    this.avatarUrl,
    this.role = 'PARTICIPANT',
    this.isMuted = false,
    this.isVideoEnabled = false,
    this.isScreenSharing = false,
    this.isSpeaking = false,
    this.agoraUid,
  });

  HuddleParticipantModel copyWith({
    String? id,
    String? userId,
    String? displayName,
    String? avatarUrl,
    String? role,
    bool? isMuted,
    bool? isVideoEnabled,
    bool? isScreenSharing,
    bool? isSpeaking,
    int? agoraUid,
  }) {
    return HuddleParticipantModel(
      id: id ?? this.id,
      userId: userId ?? this.userId,
      displayName: displayName ?? this.displayName,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      role: role ?? this.role,
      isMuted: isMuted ?? this.isMuted,
      isVideoEnabled: isVideoEnabled ?? this.isVideoEnabled,
      isScreenSharing: isScreenSharing ?? this.isScreenSharing,
      isSpeaking: isSpeaking ?? this.isSpeaking,
      agoraUid: agoraUid ?? this.agoraUid,
    );
  }

  factory HuddleParticipantModel.fromJson(Map<String, dynamic> json) {
    final user = json['user'] as Map<String, dynamic>?;
    return HuddleParticipantModel(
      id: json['id']?.toString() ?? '',
      userId: json['userId']?.toString() ?? user?['id']?.toString() ?? '',
      displayName: user?['name']?.toString() ??
          user?['username']?.toString() ??
          json['displayName']?.toString() ??
          'Teammate',
      avatarUrl: user?['avatar']?.toString() ?? json['avatarUrl']?.toString(),
      role: json['role']?.toString() ?? 'PARTICIPANT',
      isMuted: json['isMuted'] == true,
      isVideoEnabled: json['isVideoEnabled'] == true,
      isScreenSharing: json['isScreenSharing'] == true,
      isSpeaking: json['isSpeaking'] == true,
      agoraUid: json['agoraUid'] is int ? json['agoraUid'] : int.tryParse(json['agoraUid']?.toString() ?? ''),
    );
  }
}

class HuddleSessionModel {
  final String meetingId;
  final String channelId;
  final String channelName;
  final String channelTitle;
  final String workspaceId;
  final String hostId;
  final int myAgoraUid;
  final String agoraToken;
  final bool isMuted;
  final bool isVideoEnabled;
  final bool isSpeakerOn;
  final bool isMinimized;
  final List<HuddleParticipantModel> participants;
  final String? activeSpeakerUserId;
  final int duration;

  HuddleSessionModel({
    required this.meetingId,
    required this.channelId,
    required this.channelName,
    required this.channelTitle,
    required this.workspaceId,
    required this.hostId,
    required this.myAgoraUid,
    required this.agoraToken,
    this.isMuted = false,
    this.isVideoEnabled = false,
    this.isSpeakerOn = true,
    this.isMinimized = false,
    this.participants = const [],
    this.activeSpeakerUserId,
    this.duration = 0,
  });

  HuddleSessionModel copyWith({
    String? meetingId,
    String? channelId,
    String? channelName,
    String? channelTitle,
    String? workspaceId,
    String? hostId,
    int? myAgoraUid,
    String? agoraToken,
    bool? isMuted,
    bool? isVideoEnabled,
    bool? isSpeakerOn,
    bool? isMinimized,
    List<HuddleParticipantModel>? participants,
    String? activeSpeakerUserId,
    int? duration,
  }) {
    return HuddleSessionModel(
      meetingId: meetingId ?? this.meetingId,
      channelId: channelId ?? this.channelId,
      channelName: channelName ?? this.channelName,
      channelTitle: channelTitle ?? this.channelTitle,
      workspaceId: workspaceId ?? this.workspaceId,
      hostId: hostId ?? this.hostId,
      myAgoraUid: myAgoraUid ?? this.myAgoraUid,
      agoraToken: agoraToken ?? this.agoraToken,
      isMuted: isMuted ?? this.isMuted,
      isVideoEnabled: isVideoEnabled ?? this.isVideoEnabled,
      isSpeakerOn: isSpeakerOn ?? this.isSpeakerOn,
      isMinimized: isMinimized ?? this.isMinimized,
      participants: participants ?? this.participants,
      activeSpeakerUserId: activeSpeakerUserId ?? this.activeSpeakerUserId,
      duration: duration ?? this.duration,
    );
  }
}
