import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:agora_rtc_engine/agora_rtc_engine.dart';
import '../../../../core/services/agora_rtc_service.dart';
import '../../data/models/call_session_model.dart';
import '../providers/call_provider.dart';

class CallPage extends ConsumerWidget {
  const CallPage({super.key});

  String _formatDuration(int seconds) {
    final m = seconds ~/ 60;
    final s = seconds % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(callProvider);
    final notifier = ref.read(callProvider.notifier);
    final agora = AgoraRtcService();

    if (session == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (Navigator.canPop(context)) {
          Navigator.pop(context);
        }
      });
      return const Scaffold(backgroundColor: Color(0xFF0F172A));
    }

    final primaryRemoteUid = agora.remoteUids.isNotEmpty ? agora.remoteUids.first : null;

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      body: SafeArea(
        child: Stack(
          children: [
            // 1. Main Background / Remote Video Canvas
            if (session.isVideoEnabled && primaryRemoteUid != null)
              Positioned.fill(
                child: AgoraVideoView(
                  controller: VideoViewController.remote(
                    rtcEngine: agora.engine,
                    canvas: VideoCanvas(uid: primaryRemoteUid),
                    connection: RtcConnection(channelId: session.channelName),
                  ),
                ),
              )
            else
              // Audio-only or waiting for remote video: Beautiful Avatar & Waveform
              Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 110,
                      height: 110,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: const Color(0xFF3B82F6).withValues(alpha: 0.2),
                        border: Border.all(
                          color: session.status == CallStatus.connected
                              ? const Color(0xFF10B981)
                              : const Color(0xFF3B82F6),
                          width: 3,
                        ),
                      ),
                      child: Center(
                        child: Text(
                          session.callerName.isNotEmpty ? session.callerName[0].toUpperCase() : 'U',
                          style: const TextStyle(
                            fontSize: 44,
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    Text(
                      session.callerName,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      session.status == CallStatus.connected
                          ? 'In Call • ${_formatDuration(session.duration)}'
                          : session.status == CallStatus.ringing
                              ? 'Ringing...'
                              : 'Connecting...',
                      style: TextStyle(
                        fontSize: 14,
                        color: session.status == CallStatus.connected
                            ? const Color(0xFF34D399)
                            : Colors.white70,
                      ),
                    ),
                  ],
                ),
              ),

            // 2. Local Video Picture-in-Picture (PIP)
            if (session.isVideoEnabled)
              Positioned(
                top: 20,
                right: 20,
                width: 110,
                height: 150,
                child: Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: Colors.white24, width: 2),
                    boxShadow: const [
                      BoxShadow(color: Colors.black54, blurRadius: 10),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: AgoraVideoView(
                    controller: VideoViewController(
                      rtcEngine: agora.engine,
                      canvas: const VideoCanvas(uid: 0),
                    ),
                  ),
                ),
              ),

            // 3. Top Call Status Pill
            Positioned(
              top: 20,
              left: 20,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.6),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: Colors.white10),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: session.status == CallStatus.connected
                            ? const Color(0xFF10B981)
                            : Colors.amber,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      session.status == CallStatus.connected
                          ? _formatDuration(session.duration)
                          : 'Calling...',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // 4. Bottom Controls Floating Bar
            Positioned(
              bottom: 30,
              left: 20,
              right: 20,
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
                decoration: BoxDecoration(
                  color: const Color(0xFF1E293B).withValues(alpha: 0.95),
                  borderRadius: BorderRadius.circular(28),
                  border: Border.all(color: Colors.white12),
                  boxShadow: const [
                    BoxShadow(color: Colors.black45, blurRadius: 20),
                  ],
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    // Mute Button
                    _ControlButton(
                      icon: session.isMuted ? Icons.mic_off : Icons.mic,
                      color: session.isMuted ? Colors.redAccent : Colors.white24,
                      onPressed: notifier.toggleMute,
                    ),

                    // Video Toggle Button
                    _ControlButton(
                      icon: session.isVideoEnabled ? Icons.videocam : Icons.videocam_off,
                      color: session.isVideoEnabled ? const Color(0xFF7C3AED) : Colors.white24,
                      onPressed: notifier.toggleVideo,
                    ),

                    // Switch Camera (if video active)
                    if (session.isVideoEnabled)
                      _ControlButton(
                        icon: Icons.flip_camera_ios,
                        color: Colors.white24,
                        onPressed: notifier.switchCamera,
                      ),

                    // Speakerphone Toggle
                    _ControlButton(
                      icon: session.isSpeakerOn ? Icons.volume_up : Icons.volume_down,
                      color: session.isSpeakerOn ? const Color(0xFF0284C7) : Colors.white24,
                      onPressed: notifier.toggleSpeaker,
                    ),

                    // End Call Button
                    _ControlButton(
                      icon: Icons.call_end,
                      color: Colors.red,
                      onPressed: notifier.hangup,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ControlButton extends StatelessWidget {
  final IconData icon;
  final Color color;
  final VoidCallback onPressed;

  const _ControlButton({
    required this.icon,
    required this.color,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(24),
      child: Container(
        width: 48,
        height: 48,
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
        ),
        child: Icon(icon, color: Colors.white, size: 22),
      ),
    );
  }
}
