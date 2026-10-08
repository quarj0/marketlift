import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'core/marketlift_state.dart';
import 'design/marketlift_ui.dart';
import 'screens/discovery.dart';
import 'screens/listing_detail.dart';
import 'screens/auth_account.dart';
import 'screens/messaging.dart';
import 'screens/selling.dart';
import 'screens/orders.dart';
import 'screens/checkout.dart';
import 'screens/seller_verification.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      systemNavigationBarColor: Colors.transparent,
      statusBarColor: Colors.transparent,
    ),
  );
  final state = MarketliftState();
  await state.initialize();
  runApp(
    ChangeNotifierProvider.value(value: state, child: const MarketliftApp()),
  );
}

class MarketliftApp extends StatefulWidget {
  const MarketliftApp({super.key});
  @override
  State<MarketliftApp> createState() => _MarketliftAppState();
}

class _MarketliftAppState extends State<MarketliftApp> {
  final GlobalKey<ScaffoldMessengerState> _messengerKey =
      GlobalKey<ScaffoldMessengerState>();
  StreamSubscription<Map<String, dynamic>>? _events;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _events ??= context.read<MarketliftState>().events.listen((event) {
      if (event['type'] != 'notification.created') return;
      final data = event['data'];
      if (data is! Map) return;
      final notice = data['notification'];
      if (notice is! Map) return;
      final text = (notice['title'] ?? 'New Marketlift notification')
          .toString();
      _messengerKey.currentState?.showSnackBar(
        SnackBar(
          content: Text(text),
          behavior: SnackBarBehavior.floating,
          action: SnackBarAction(
            label: 'View',
            onPressed: () => router.push('/notifications'),
          ),
        ),
      );
    });
  }

  late final GoRouter router = GoRouter(
    initialLocation: '/',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, route, navigationShell) =>
            MobileShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [GoRoute(path: '/', builder: (_, _) => const HomeScreen())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/search',
                builder: (_, route) => SearchScreen(
                  initialCategory: route.uri.queryParameters['category'] ?? '',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/sell',
                builder: (_, _) => const SellerDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/messages',
                builder: (_, _) => const InboxScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/account',
                builder: (_, _) => const AccountScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/listing/:slug',
        builder: (_, state) => ListingDetailScreen(
          slug: Uri.decodeComponent(state.pathParameters['slug'] ?? ''),
        ),
      ),
      GoRoute(
        path: '/conversation/:id',
        builder: (_, state) =>
            ConversationScreen(id: state.pathParameters['id'] ?? ''),
      ),
      GoRoute(path: '/sign-in', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
      GoRoute(
        path: '/verify/:id',
        builder: (_, state) =>
            VerifyScreen(id: state.pathParameters['id'] ?? ''),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, _) => const PasswordResetScreen(),
      ),
      GoRoute(path: '/saved', builder: (_, _) => const SavedScreen()),
      GoRoute(path: '/orders', builder: (_, _) => const OrdersScreen()),
      GoRoute(
        path: '/seller-orders',
        builder: (_, _) => const OrdersScreen(seller: true),
      ),
      GoRoute(
        path: '/seller-verification',
        builder: (_, _) => const SellerVerificationScreen(),
      ),
      GoRoute(
        path: '/checkout/:id',
        builder: (_, state) => CheckoutScreen(
          listingId: state.pathParameters['id'] ?? '',
        ),
      ),
      GoRoute(
        path: '/notifications',
        builder: (_, _) => const NotificationScreen(),
      ),
      GoRoute(path: '/settings', builder: (_, _) => const PreferencesScreen()),
      GoRoute(
        path: '/sell/create',
        builder: (_, _) => const CreateListingScreen(),
      ),
    ],
    errorBuilder: (_, state) => Scaffold(
      appBar: AppBar(title: const Text('Marketlift')),
      body: Center(child: Text('Page unavailable: ${state.error}')),
    ),
  );

  @override
  void dispose() {
    _events?.cancel();
    router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return MaterialApp.router(
      title: 'Marketlift',
      scaffoldMessengerKey: _messengerKey,
      debugShowCheckedModeBanner: false,
      theme: marketliftTheme(Brightness.light),
      darkTheme: marketliftTheme(Brightness.dark),
      themeMode: ThemeMode.system,
      locale: Locale(state.language, state.language == 'pt' ? 'BR' : 'US'),
      supportedLocales: const [Locale('pt', 'BR'), Locale('en', 'US')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
    );
  }
}

class MobileShell extends StatelessWidget {
  const MobileShell({required this.navigationShell, super.key});
  final StatefulNavigationShell navigationShell;
  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    final index = navigationShell.currentIndex;
    return Scaffold(
      appBar: AppBar(
        title: const Brand(),
        actions: [
          IconButton(
            tooltip: state.t('Notificações', 'Notifications'),
            icon: state.unreadNotifications > 0
                ? Badge.count(
                    count: state.unreadNotifications,
                    child: const Icon(Icons.notifications_none_rounded),
                  )
                : const Icon(Icons.notifications_none_rounded),
            onPressed: () => context.push('/notifications'),
          ),
          const SizedBox(width: 6),
        ],
      ),
      body: SafeArea(top: false, child: navigationShell),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (target) =>
            navigationShell.goBranch(target, initialLocation: target == index),
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home_rounded),
            label: state.t('Início', 'Home'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.search_rounded),
            label: state.t('Buscar', 'Search'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.add_circle_outline_rounded),
            selectedIcon: const Icon(Icons.add_circle_rounded, color: accent),
            label: state.t('Vender', 'Sell'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.chat_bubble_outline_rounded),
            label: state.t('Mensagens', 'Messages'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline_rounded),
            label: state.t('Conta', 'Account'),
          ),
        ],
      ),
    );
  }
}
