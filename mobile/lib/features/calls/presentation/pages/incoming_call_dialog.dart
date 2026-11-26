import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers/call_provider.dart';
import 'call_page.dart';

class IncomingCallDialog extends ConsumerWidget {
  final Map<String, dynamic> callData;

  const IncomingCallDialog({
    super.key,
    required this.callData,
  });

  static void show(BuildContext context, Map<String, dynamic> callData) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => IncomingCallDialog(callData: callData),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final callerName = callData['callerName']?.toString() ?? 'Teammate';
    final isVideo = callData['isVideo'] == true || callData['callType'] == 'VIDEO';
    final callId = callData['callId']?.toString() ?? '';

    return Dialog(
      backgroundColor: const Color(0xFF1E293B),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Caller Avatar with pulsing indicator
            Container(
              width: 90,
              height: 90,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: const Color(0xFF3B82F6).withValues(alpha: 0.2),
                border: Border.all(color: const Color(0xFF3B82F6), width: 3),
              ),
              child: Center(
                child: Text(
                  callerName.isNotEmpty ? callerName[0].toUpperCase() : 'U',
                  style: const TextStyle(
                    fontSize: 36,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 20),

            // Caller Name
            Text(
              callerName,
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
                color: Colors.white,
              ),
            ),
            const SizedBox(height: 6),

            // Call Type Badge
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  isVideo ? Icons.videocam_rounded : Icons.phone_in_talk_rounded,
                  size: 16,
                  color: const Color(0xFF94A3B8),
                ),
                const SizedBox(width: 6),
                Text(
                  isVideo ? 'Incoming Video Call...' : 'Incoming Audio Call...',
                  style: const TextStyle(
                    fontSize: 14,
                    color: Color(0xFF94A3B8),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 32),

            // Action Buttons: Reject & Accept
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                // Reject Button
                GestureDetector(
                  onTap: () {
                    Navigator.of(context, rootNavigator: true).pop();
                    ref.read(callProvider.notifier).rejectCall(callId);
                  },
                  child: Column(
                    children: [
                      Container(
                        width: 60,
                        height: 60,
                        decoration: const BoxDecoration(
                          color: Colors.redAccent,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.call_end_rounded, color: Colors.white, size: 28),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Decline',
                        style: TextStyle(color: Colors.white70, fontSize: 13),
                      ),
                    ],
                  ),
                ),

                // Accept Button
                GestureDetector(
                  onTap: () async {
                    Navigator.of(context, rootNavigator: true).pop();
                    await ref.read(callProvider.notifier).acceptCall(callData);
                    if (context.mounted) {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const CallPage()),
                      );
                    }
                  },
                  child: Column(
                    children: [
                      Container(
                        width: 60,
                        height: 60,
                        decoration: const BoxDecoration(
                          color: Color(0xFF10B981),
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          isVideo ? Icons.videocam_rounded : Icons.call_rounded,
                          color: Colors.white,
                          size: 28,
                        ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Accept',
                        style: TextStyle(color: Colors.white70, fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
