import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers/huddle_provider.dart';
import '../pages/huddle_page.dart';

class FloatingHuddlePill extends ConsumerWidget {
  const FloatingHuddlePill({super.key});

  String _formatDuration(int seconds) {
    final m = seconds ~/ 60;
    final s = seconds % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final huddle = ref.watch(huddleProvider);
    if (huddle == null || !huddle.isMinimized) {
      return const SizedBox.shrink();
    }

    final notifier = ref.read(huddleProvider.notifier);

    return Positioned(
      bottom: 24,
      left: 16,
      right: 16,
      child: Material(
        elevation: 12,
        borderRadius: BorderRadius.circular(16),
        color: const Color(0xFF1E293B),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () {
            notifier.setMinimized(false);
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const HuddlePage()),
            );
          },
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFF10B981).withValues(alpha: 0.6), width: 1.5),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF10B981).withValues(alpha: 0.15),
                  blurRadius: 16,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Row(
              children: [
                // Live indicator dot with pulse style
                Container(
                  width: 10,
                  height: 10,
                  decoration: const BoxDecoration(
                    color: Color(0xFF10B981),
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 12),

                // Channel Info & duration
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.headphones_rounded, size: 14, color: Color(0xFF10B981)),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(
                              huddle.channelTitle,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 14,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${huddle.participants.length + 1} in huddle • ${_formatDuration(huddle.duration)}',
                        style: const TextStyle(
                          color: Color(0xFF94A3B8),
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),

                // Mute toggle
                IconButton(
                  onPressed: () => notifier.toggleMute(),
                  icon: Icon(
                    huddle.isMuted ? Icons.mic_off_rounded : Icons.mic_rounded,
                    color: huddle.isMuted ? Colors.redAccent : Colors.white,
                    size: 22,
                  ),
                  tooltip: huddle.isMuted ? 'Unmute' : 'Mute',
                ),

                // Leave button
                IconButton(
                  onPressed: () => notifier.leaveHuddle(),
                  icon: const Icon(
                    Icons.call_end_rounded,
                    color: Colors.redAccent,
                    size: 22,
                  ),
                  tooltip: 'Leave Huddle',
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
