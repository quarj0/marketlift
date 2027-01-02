import 'dart:async';

import 'package:app_links/app_links.dart';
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
import 'screens/onboarding.dart';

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
          action: SnackBarAction(
            label: 'View',
            textColor: accent,
            onPressed: () => router.push('/notifications'),
          ),
        ),
      );
    });
  }

  StreamSubscription<Uri>? _links;

  @override
  void initState() {
    super.initState();
    _links = AppLinks().uriLinkStream.listen(_handleLink);
  }

  Future<void> _handleLink(Uri link) async {
    final isGoogleCallback =
        link.scheme == 'marketlift' &&
        link.host == 'auth' &&
        link.path == '/google';
    if (!isGoogleCallback) return;
    final app = context.read<MarketliftState>();
    try {
      final pendingId = await app.completeGoogle(link);
      if (!mounted) return;
      if (pendingId != null) {
        router.go('/verify/$pendingId');
        return;
      }
      if (!app.signedIn) return;
      final auth = {'/sign-in', '/register'};
      while (router.canPop() &&
          auth.contains(router.routerDelegate.currentConfiguration.uri.path)) {
        router.pop();
      }
      _messengerKey.currentState?.showSnackBar(
        SnackBar(
          content: Text(
            app.t('Você entrou com o Google.', 'Signed in with Google.'),
          ),
        ),
      );
    } catch (error) {
      _messengerKey.currentState?.showSnackBar(
        SnackBar(content: Text(error.toString())),
      );
    }
  }

  late final GoRouter router = GoRouter(
    initialLocation: '/splash',
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const SplashScreen()),
      GoRoute(path: '/welcome', builder: (_, _) => const OnboardingScreen()),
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
        builder: (_, state) => PasswordResetScreen(
          token: state.uri.queryParameters['token'] ?? '',
        ),
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, state) => PasswordResetScreen(
          token: state.uri.queryParameters['token'] ?? '',
        ),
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
        builder: (_, state) =>
            CheckoutScreen(listingId: state.pathParameters['id'] ?? ''),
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
    errorBuilder: (context, state) => Scaffold(
      appBar: AppBar(title: const Brand()),
      body: emptyState(
        context,
        Icons.explore_off_outlined,
        'Page unavailable',
        '${state.error}',
      ),
    ),
  );

  @override
  void dispose() {
    _events?.cancel();
    _links?.cancel();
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

/// Tab shell. Every tab owns its header so screens can size them freely;
/// the center "Sell" destination is emphasised with the brand orange.
class MobileShell extends StatelessWidget {
  const MobileShell({required this.navigationShell, super.key});
  final StatefulNavigationShell navigationShell;
  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    final index = navigationShell.currentIndex;
    return Scaffold(
      body: SafeArea(bottom: false, child: navigationShell),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: context.line)),
        ),
        child: NavigationBar(
          selectedIndex: index,
          onDestinationSelected: (target) => navigationShell.goBranch(
            target,
            initialLocation: target == index,
          ),
          destinations: [
            NavigationDestination(
              icon: const Icon(Icons.home_outlined),
              selectedIcon: const Icon(Icons.home_rounded),
              label: state.t('Início', 'Home'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.search_rounded),
              selectedIcon: const Icon(Icons.search_rounded),
              label: state.t('Buscar', 'Search'),
            ),
            NavigationDestination(
              icon: const _SellIcon(),
              selectedIcon: const _SellIcon(),
              label: state.t('Vender', 'Sell'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              selectedIcon: const Icon(Icons.chat_bubble_rounded),
              label: state.t('Mensagens', 'Messages'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.person_outline_rounded),
              selectedIcon: const Icon(Icons.person_rounded),
              label: state.t('Conta', 'Account'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SellIcon extends StatelessWidget {
  const _SellIcon();
  @override
  Widget build(BuildContext context) => Container(
    width: 38,
    height: 28,
    decoration: BoxDecoration(
      color: accent,
      borderRadius: BorderRadius.circular(10),
    ),
    child: const Icon(Icons.add_rounded, color: deepNavy, size: 22),
  );
}
