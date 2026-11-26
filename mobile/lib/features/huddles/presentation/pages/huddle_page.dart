import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:agora_rtc_engine/agora_rtc_engine.dart';
import '../../../../core/services/agora_rtc_service.dart';
import '../providers/huddle_provider.dart';
import '../../data/models/huddle_session_model.dart';

class HuddlePage extends ConsumerWidget {
  const HuddlePage({super.key});

  String _formatDuration(int seconds) {
    final m = seconds ~/ 60;
    final s = seconds % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final huddle = ref.watch(huddleProvider);
    final notifier = ref.read(huddleProvider.notifier);
    final agora = AgoraRtcService();

    if (huddle == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (Navigator.canPop(context)) {
          Navigator.pop(context);
        }
      });
      return const Scaffold(backgroundColor: Color(0xFF0F172A));
    }

    final totalParticipants = huddle.participants.length + 1;

    return PopScope(
      canPop: true,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) notifier.setMinimized(true);
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0F172A),
        appBar: AppBar(
          backgroundColor: const Color(0xFF1E293B),
          elevation: 0,
          leading: IconButton(
            icon: const Icon(Icons.keyboard_arrow_down_rounded, size: 28, color: Colors.white),
            tooltip: 'Minimize Huddle',
            onPressed: () {
              notifier.setMinimized(true);
              Navigator.pop(context);
            },
          ),
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.headphones_rounded, size: 16, color: Color(0xFF10B981)),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(
                      huddle.channelTitle,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                'Live • ${_formatDuration(huddle.duration)} • $totalParticipants in huddle',
                style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
              ),
            ],
          ),
          actions: [
            IconButton(
              icon: Icon(
                huddle.isSpeakerOn ? Icons.volume_up_rounded : Icons.volume_down_rounded,
                color: Colors.white,
              ),
              tooltip: 'Toggle Speaker',
              onPressed: () => notifier.toggleSpeaker(),
            ),
          ],
        ),
        body: SafeArea(
          child: Column(
            children: [
              // Grid of participants
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(12.0),
                  child: _buildParticipantGrid(context, huddle, agora),
                ),
              ),

              // Bottom control bar
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
                decoration: const BoxDecoration(
                  color: Color(0xFF1E293B),
                  borderRadius: BorderRadius.only(
                    topLeft: Radius.circular(24),
                    topRight: Radius.circular(24),
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    // Mute / Unmute
                    _buildControlButton(
                      icon: huddle.isMuted ? Icons.mic_off_rounded : Icons.mic_rounded,
                      label: huddle.isMuted ? 'Unmute' : 'Mute',
                      isActive: !huddle.isMuted,
                      activeColor: const Color(0xFF334155),
                      inactiveColor: Colors.redAccent.withValues(alpha: 0.2),
                      iconColor: huddle.isMuted ? Colors.redAccent : Colors.white,
                      onTap: () => notifier.toggleMute(),
                    ),

                    // Camera On / Off
                    _buildControlButton(
                      icon: huddle.isVideoEnabled ? Icons.videocam_rounded : Icons.videocam_off_rounded,
                      label: huddle.isVideoEnabled ? 'Stop Video' : 'Start Video',
                      isActive: huddle.isVideoEnabled,
                      activeColor: const Color(0xFF3B82F6).withValues(alpha: 0.2),
                      inactiveColor: const Color(0xFF334155),
                      iconColor: huddle.isVideoEnabled ? const Color(0xFF60A5FA) : Colors.white70,
                      onTap: () => notifier.toggleVideo(),
                    ),

                    // Switch Camera (only when video active)
                    if (huddle.isVideoEnabled)
                      _buildControlButton(
                        icon: Icons.flip_camera_ios_rounded,
                        label: 'Flip',
                        isActive: true,
                        activeColor: const Color(0xFF334155),
                        inactiveColor: const Color(0xFF334155),
                        iconColor: Colors.white,
                        onTap: () => notifier.switchCamera(),
                      ),

                    // Leave Huddle
                    _buildControlButton(
                      icon: Icons.call_end_rounded,
                      label: 'Leave',
                      isActive: true,
                      activeColor: Colors.redAccent,
                      inactiveColor: Colors.redAccent,
                      iconColor: Colors.white,
                      onTap: () async {
                        await notifier.leaveHuddle();
                        if (context.mounted && Navigator.canPop(context)) {
                          Navigator.pop(context);
                        }
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildParticipantGrid(BuildContext context, HuddleSessionModel huddle, AgoraRtcService agora) {
    final List<Widget> cards = [];

    // 1. Local user card
    final isMeSpeaking = huddle.activeSpeakerUserId == 'me';
    cards.add(_buildCard(
      title: 'You',
      isSpeaking: isMeSpeaking,
      isMuted: huddle.isMuted,
      isVideo: huddle.isVideoEnabled,
      videoWidget: huddle.isVideoEnabled
          ? AgoraVideoView(
              controller: VideoViewController(
                rtcEngine: agora.engine,
                canvas: const VideoCanvas(uid: 0),
              ),
            )
          : null,
    ));

    // 2. Remote participants
    for (final participant in huddle.participants) {
      final isSpeaking = huddle.activeSpeakerUserId == participant.userId || participant.isSpeaking;
      final remoteUid = participant.agoraUid ?? (agora.remoteUids.isNotEmpty ? agora.remoteUids.first : null);

      cards.add(_buildCard(
        title: participant.displayName,
        isSpeaking: isSpeaking,
        isMuted: participant.isMuted,
        isVideo: participant.isVideoEnabled && remoteUid != null,
        videoWidget: (participant.isVideoEnabled && remoteUid != null)
            ? AgoraVideoView(
                controller: VideoViewController.remote(
                  rtcEngine: agora.engine,
                  canvas: VideoCanvas(uid: remoteUid),
                  connection: RtcConnection(channelId: huddle.channelName),
                ),
              )
            : null,
      ));
    }

    // Grid layout calculation
    final crossAxisCount = cards.length <= 2 ? 1 : 2;

    return GridView.builder(
      itemCount: cards.length,
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: crossAxisCount,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: crossAxisCount == 1 ? 1.4 : 0.85,
      ),
      itemBuilder: (context, index) => cards[index],
    );
  }

  Widget _buildCard({
    required String title,
    required bool isSpeaking,
    required bool isMuted,
    required bool isVideo,
    Widget? videoWidget,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isSpeaking ? const Color(0xFF10B981) : Colors.white10,
          width: isSpeaking ? 3 : 1,
        ),
        boxShadow: isSpeaking
            ? [
                BoxShadow(
                  color: const Color(0xFF10B981).withValues(alpha: 0.3),
                  blurRadius: 10,
                  spreadRadius: 1,
                ),
              ]
            : null,
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          // Video or Avatar
          if (isVideo && videoWidget != null)
            Positioned.fill(child: videoWidget)
          else
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircleAvatar(
                    radius: 36,
                    backgroundColor: const Color(0xFF3B82F6).withValues(alpha: 0.2),
                    child: Text(
                      title.isNotEmpty ? title[0].toUpperCase() : 'U',
                      style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    title,
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: Colors.white),
                  ),
                ],
              ),
            ),

          // Bottom name tag & status badges
          Positioned(
            left: 8,
            bottom: 8,
            right: 8,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.6),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    title,
                    style: const TextStyle(fontSize: 12, color: Colors.white),
                  ),
                ),
                if (isMuted)
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(
                      color: Colors.redAccent,
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.mic_off_rounded, size: 14, color: Colors.white),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildControlButton({
    required IconData icon,
    required String label,
    required bool isActive,
    required Color activeColor,
    required Color inactiveColor,
    required Color iconColor,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: isActive ? activeColor : inactiveColor,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: iconColor, size: 24),
          ),
          const SizedBox(height: 6),
          Text(
            label,
            style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
          ),
        ],
      ),
    );
  }
}
