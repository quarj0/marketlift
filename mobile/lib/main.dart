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
import 'screens/account_management.dart';
import 'screens/support.dart';
import 'screens/online_sales.dart';
import 'screens/saved_searches.dart';
import 'screens/seller_payments.dart';
import 'screens/payment_verification.dart';
import 'screens/markets.dart';
import 'screens/seller_profile.dart';
import 'screens/recover_account.dart';
import 'screens/delivery_jobs.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      systemNavigationBarColor: Colors.transparent,
      statusBarColor: Colors.transparent,
    ),
  );
  final state = MarketliftState();
  runApp(
    ChangeNotifierProvider.value(
      value: state,
      child: const MarketliftStartup(),
    ),
  );
  unawaited(state.initialize());
}

class MarketliftStartup extends StatelessWidget {
  const MarketliftStartup({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (app.ready) return MarketliftApp(key: ValueKey(app.countryCode));
    return MaterialApp(
      title: 'Marketlift',
      debugShowCheckedModeBanner: false,
      theme: marketliftTheme(Brightness.light),
      darkTheme: marketliftTheme(Brightness.dark),
      themeMode: ThemeMode.system,
      home: Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Brand(),
              const SizedBox(height: 24),
              CircularProgressIndicator.adaptive(
                semanticsLabel: app.t(
                  'Carregando Marketlift',
                  'Loading Marketlift',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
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
    initialLocation: context.read<MarketliftState>().initialRoute,
    redirect: (context, route) {
      final app = context.read<MarketliftState>();
      const private = [
        '/saved-searches',
        '/seller-payments',
        '/payment-verification',
        '/reviews',
        '/seller-reviews',
        '/seller-profile',
        '/seller-settings',
        '/profile',
        '/security',
        '/delete-account',
        '/support',
        '/saved',
        '/orders',
        '/seller-orders',
        '/seller-verification',
        '/conversation',
        '/sell/online',
        '/sell/create',
        '/sell/edit',
        '/delivery',
      ];
      if (!app.signedIn &&
          private.any(
            (p) => route.uri.path == p || route.uri.path.startsWith('$p/'),
          ))
        return Uri(
          path: '/sign-in',
          queryParameters: {'returnTo': route.uri.toString()},
        ).toString();
      return null;
    },
    routes: [
      GoRoute(
        path: '/sell/online/:id',
        builder: (_, s) => OnlineSalesScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/saved-searches',
        builder: (_, _) => const SavedSearchesScreen(),
      ),
      GoRoute(
        path: '/seller-payments',
        builder: (_, _) => const SellerPaymentsScreen(),
      ),
      GoRoute(
        path: '/payment-verification',
        builder: (_, _) => const PaymentVerificationScreen(),
      ),
      GoRoute(
        path: '/sell/edit/:id',
        builder: (_, s) =>
            CreateListingScreen(listingId: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/seller/:id',
        builder: (_, s) => SellerProfileScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/reviews', builder: (_, _) => const ReviewsScreen()),
      GoRoute(
        path: '/seller-reviews',
        builder: (_, _) => const ReviewsScreen(seller: true),
      ),
      GoRoute(
        path: '/seller-profile',
        builder: (_, _) => const SellerEditProfileScreen(),
      ),
      GoRoute(
        path: '/seller-settings',
        builder: (_, _) => const SellerSettingsScreen(),
      ),
      GoRoute(path: '/markets', builder: (_, _) => const MarketsScreen()),
      GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
      GoRoute(path: '/security', builder: (_, _) => const SecurityScreen()),
      GoRoute(
        path: '/delete-account',
        builder: (_, _) => const DeleteAccountScreen(),
      ),
      GoRoute(path: '/help', builder: (_, _) => const LegalScreen()),
      GoRoute(path: '/about', builder: (_, _) => const AboutScreen()),
      GoRoute(
        path: '/recover-account',
        builder: (_, _) => const RecoverAccountScreen(),
      ),
      GoRoute(path: '/delivery', builder: (_, _) => const DeliveryJobsScreen()),
      GoRoute(path: '/support', builder: (_, _) => const SupportScreen()),
      GoRoute(path: '/support/new', builder: (_, _) => const NewTicketScreen()),
      GoRoute(
        path: '/support/:id',
        builder: (_, s) => TicketScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/report/:type/:id',
        builder: (_, s) => ReportScreen(
          type: s.pathParameters['type']!,
          id: s.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, s) =>
            ResetConfirmScreen(token: s.uri.queryParameters['token'] ?? ''),
      ),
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
                  criteria: route.uri.queryParameters,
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
      GoRoute(
        path: '/verify',
        redirect: (_, s) => s.uri.queryParameters['userId'] == null
            ? '/sign-in'
            : '/verify/${Uri.encodeComponent(s.uri.queryParameters['userId']!)}',
      ),
      GoRoute(
        path: '/category/:id',
        redirect: (_, s) => Uri(
          path: '/search',
          queryParameters: {'category': s.pathParameters['id']!},
        ).toString(),
      ),
      GoRoute(
        path: '/account/support/:id',
        redirect: (_, s) => '/support/${s.pathParameters['id']}',
      ),
      GoRoute(path: '/selling/profile', redirect: (_, _) => '/seller-profile'),
      GoRoute(
        path: '/selling/settings',
        redirect: (_, _) => '/seller-settings',
      ),
      GoRoute(path: '/selling/reviews', redirect: (_, _) => '/seller-reviews'),
      GoRoute(
        path: '/selling/payments',
        redirect: (_, _) => '/seller-payments',
      ),
      GoRoute(path: '/selling/online-sales', redirect: (_, _) => '/sell'),
      GoRoute(path: '/selling/listings', redirect: (_, _) => '/sell'),
      GoRoute(
        path: '/selling/listings/new',
        redirect: (_, _) => '/sell/create',
      ),
      GoRoute(
        path: '/selling/listings/:id/edit',
        redirect: (_, s) => '/sell/edit/${s.pathParameters['id']}',
      ),
      GoRoute(path: '/login', redirect: (_, _) => '/sign-in'),
      GoRoute(path: '/account/profile', redirect: (_, _) => '/profile'),
      GoRoute(path: '/account/settings', redirect: (_, _) => '/settings'),
      GoRoute(path: '/account/orders', redirect: (_, _) => '/orders'),
      GoRoute(path: '/account/saved', redirect: (_, _) => '/saved'),
      GoRoute(path: '/account/support', redirect: (_, _) => '/support'),
      GoRoute(path: '/selling', redirect: (_, _) => '/sell'),
      GoRoute(path: '/selling/orders', redirect: (_, _) => '/seller-orders'),
      GoRoute(
        path: '/selling/verification',
        redirect: (_, _) => '/seller-verification',
      ),
      GoRoute(
        path: '/messages/:id',
        redirect: (_, s) => '/conversation/${s.pathParameters['id']}',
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
    errorBuilder: (_, state) => Scaffold(
      appBar: AppBar(title: const Text('Marketlift')),
      body: Center(
        child: FilledButton(
          onPressed: () => router.go('/'),
          child: const Text('Voltar ao início / Go home'),
        ),
      ),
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
            tooltip: state.t('País', 'Country'),
            icon: const Icon(Icons.public),
            onPressed: () => context.push('/markets'),
          ),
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
