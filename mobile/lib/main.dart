import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/network/api_client.dart';
import 'core/network/socket_client.dart';
import 'features/calls/presentation/pages/call_page.dart';
import 'features/calls/presentation/pages/incoming_call_dialog.dart';
import 'features/calls/presentation/providers/call_provider.dart';
import 'features/huddles/presentation/pages/huddle_page.dart';
import 'features/huddles/presentation/providers/huddle_provider.dart';
import 'features/huddles/presentation/widgets/floating_huddle_pill.dart';

final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: SlacApp()));
}

class SlacApp extends ConsumerStatefulWidget {
  const SlacApp({super.key});

  @override
  ConsumerState<SlacApp> createState() => _SlacAppState();
}

class _SlacAppState extends ConsumerState<SlacApp> {
  StreamSubscription? _incomingCallSub;

  @override
  void initState() {
    super.initState();
    _setupGlobalSocketListeners();
  }

  void _setupGlobalSocketListeners() {
    _incomingCallSub = SocketClient().onIncomingCall.listen((data) {
      final navState = navigatorKey.currentState;
      if (navState != null && navState.mounted) {
        // ignore: use_build_context_synchronously
        IncomingCallDialog.show(navState.context, data);
      }
    });
  }

  @override
  void dispose() {
    _incomingCallSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SLAC Mobile',
      navigatorKey: navigatorKey,
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF0F172A),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF3B82F6),
          secondary: Color(0xFF10B981),
          surface: Color(0xFF1E293B),
        ),
        fontFamily: 'Roboto',
      ),
      builder: (context, child) {
        return Stack(
          children: [
            child ?? const SizedBox.shrink(),
            const FloatingHuddlePill(),
          ],
        );
      },
      home: const SlacDashboardScreen(),
    );
  }
}

class SlacDashboardScreen extends ConsumerStatefulWidget {
  const SlacDashboardScreen({super.key});

  @override
  ConsumerState<SlacDashboardScreen> createState() => _SlacDashboardScreenState();
}

class _SlacDashboardScreenState extends ConsumerState<SlacDashboardScreen> {
  final _emailController = TextEditingController(text: 'alice@slac.test');
  final _passwordController = TextEditingController(text: 'Password123!');
  final _targetUserIdController = TextEditingController(text: 'user-bob-id');
  final _channelIdController = TextEditingController(text: 'general-channel-id');
  final _workspaceIdController = TextEditingController(text: 'workspace-id');

  bool _isLoggedIn = false;
  bool _isLoading = false;
  String _statusMsg = 'Ready to connect';

  Future<void> _handleLogin() async {
    setState(() => _isLoading = true);
    try {
      final res = await ApiClient().login(
        _emailController.text.trim(),
        _passwordController.text.trim(),
      );
      final token = res['accessToken'] ?? res['token'];
      if (token != null) {
        SocketClient().connect(token);
        setState(() {
          _isLoggedIn = true;
          _statusMsg = 'Connected as ${_emailController.text.trim()}';
        });
      }
    } catch (e) {
      setState(() => _statusMsg = 'Login failed: $e');
    } finally {
      setState(() => _isLoading = false);
    }
  }

  Future<void> _startOneOnOneCall({required bool isVideo}) async {
    final receiverId = _targetUserIdController.text.trim();
    if (receiverId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter target user ID')),
      );
      return;
    }

    try {
      await ref.read(callProvider.notifier).initiateCall(
            receiverId: receiverId,
            receiverName: 'Colleague',
            isVideo: isVideo,
          );
      if (mounted) {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const CallPage()),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Call failed: $e')),
        );
      }
    }
  }

  Future<void> _startChannelHuddle() async {
    final channelId = _channelIdController.text.trim();
    final workspaceId = _workspaceIdController.text.trim();
    if (channelId.isEmpty || workspaceId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter channel ID and workspace ID')),
      );
      return;
    }

    try {
      await ref.read(huddleProvider.notifier).startOrJoinHuddle(
            channelId: channelId,
            workspaceId: workspaceId,
            channelTitle: '#general',
          );
      if (mounted) {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const HuddlePage()),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Huddle failed: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF1E293B),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: const Color(0xFF3B82F6),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.hub_rounded, size: 20, color: Colors.white),
            ),
            const SizedBox(width: 10),
            const Text('SLAC Real-time Calling', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
          ],
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Status banner
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: _isLoggedIn ? const Color(0xFF10B981).withValues(alpha: 0.15) : const Color(0xFF334155),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: _isLoggedIn ? const Color(0xFF10B981) : Colors.white12,
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    _isLoggedIn ? Icons.check_circle_rounded : Icons.info_outline_rounded,
                    color: _isLoggedIn ? const Color(0xFF10B981) : const Color(0xFF94A3B8),
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      _statusMsg,
                      style: TextStyle(
                        fontSize: 13,
                        color: _isLoggedIn ? const Color(0xFF34D399) : Colors.white70,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Authentication Card
            _buildSection(
              title: '1. Authentication',
              icon: Icons.lock_person_rounded,
              child: Column(
                children: [
                  TextField(
                    controller: _emailController,
                    decoration: const InputDecoration(
                      labelText: 'Email',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.email_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _passwordController,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Password',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.lock_outline),
                    ),
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    width: double.infinity,
                    height: 48,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF3B82F6),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onPressed: _isLoading ? null : _handleLogin,
                      icon: _isLoading
                          ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : const Icon(Icons.login_rounded),
                      label: Text(_isLoggedIn ? 'Re-authenticate' : 'Sign In & Connect Gateway'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // 1-on-1 Calls Section
            _buildSection(
              title: '2. One-to-One Calling (Agora RTC)',
              icon: Icons.phone_in_talk_rounded,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _targetUserIdController,
                    decoration: const InputDecoration(
                      labelText: 'Target User ID (Receiver)',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.person_search_rounded),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            side: const BorderSide(color: Color(0xFF3B82F6)),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          onPressed: () => _startOneOnOneCall(isVideo: false),
                          icon: const Icon(Icons.phone_rounded, color: Color(0xFF60A5FA)),
                          label: const Text('Audio Call', style: TextStyle(color: Color(0xFF60A5FA))),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            backgroundColor: const Color(0xFF3B82F6),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          onPressed: () => _startOneOnOneCall(isVideo: true),
                          icon: const Icon(Icons.videocam_rounded),
                          label: const Text('Video Call'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Channel Huddle Section
            _buildSection(
              title: '3. Channel Huddles (Slack-Style)',
              icon: Icons.headphones_rounded,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _workspaceIdController,
                    decoration: const InputDecoration(
                      labelText: 'Workspace ID',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.workspaces_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _channelIdController,
                    decoration: const InputDecoration(
                      labelText: 'Channel ID',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.tag_rounded),
                    ),
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 48,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF10B981),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onPressed: _startChannelHuddle,
                      icon: const Icon(Icons.headphones_rounded),
                      label: const Text('Start / Join Channel Huddle', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 60), // Padding for floating huddle pill
          ],
        ),
      ),
    );
  }

  Widget _buildSection({
    required String title,
    required IconData icon,
    required Widget child,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.white10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 20, color: const Color(0xFF60A5FA)),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
              ),
            ],
          ),
          const SizedBox(height: 16),
          child,
        ],
      ),
    );
  }
}
