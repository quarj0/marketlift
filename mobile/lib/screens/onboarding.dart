import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';

/// Branded launch screen. It stays up for a short minimum time so the mark is
/// readable, and keeps waiting until the session restore has finished so the
/// user never lands on a signed-out home that flips to signed-in.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});
  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  static const _minimumDuration = Duration(milliseconds: 1600);
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  );
  Timer? _timer;
  bool _minimumElapsed = false;
  bool _navigated = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer(_minimumDuration, () {
      _minimumElapsed = true;
      _continueWhenReady();
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.of(context).disableAnimations) {
      _controller.value = 1;
    } else if (!_controller.isAnimating && _controller.value == 0) {
      _controller.forward();
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _continueWhenReady());
  }

  void _continueWhenReady() {
    if (!mounted || _navigated || !_minimumElapsed) return;
    final state = context.read<MarketliftState>();
    if (!state.ready) return;
    _navigated = true;
    context.go(state.onboardingSeen ? '/' : '/welcome');
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Watching keeps the screen reactive to `ready` flipping to true.
    final state = context.watch<MarketliftState>();
    if (state.ready) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _continueWhenReady());
    }
    final fade = CurvedAnimation(parent: _controller, curve: Curves.easeOut);
    final scale = Tween<double>(begin: 0.86, end: 1).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeOutBack),
    );
    return Theme(
      data: marketliftTheme(Brightness.dark),
      child: Builder(
        builder: (context) => Scaffold(
          backgroundColor: deepNavy,
          body: SafeArea(
            child: Center(
              child: FadeTransition(
                opacity: fade,
                child: ScaleTransition(
                  scale: scale,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Brand(size: 34),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          state.t(
                            'Compre e venda perto de você',
                            'Buy and sell close to home',
                          ),
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: context.muted,
                            fontSize: 15,
                            height: 1.4,
                          ),
                        ),
                        const SizedBox(height: 36),
                        SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.4,
                            color: accent,
                            semanticsLabel: state.t('Carregando', 'Loading'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Slide {
  const _Slide({
    required this.icon,
    required this.titlePt,
    required this.titleEn,
    required this.bodyPt,
    required this.bodyEn,
    required this.chips,
  });
  final IconData icon;
  final String titlePt;
  final String titleEn;
  final String bodyPt;
  final String bodyEn;
  final List<(IconData, String, String)> chips;
}

const _slides = <_Slide>[
  _Slide(
    icon: Icons.search_rounded,
    titlePt: 'Encontre o que você procura',
    titleEn: 'Find what you are looking for',
    bodyPt:
        'Busque por categoria, cidade e preço em milhares de anúncios de todo o Brasil.',
    bodyEn:
        'Search by category, city and price across thousands of listings in Brazil.',
    chips: [
      (Icons.category_outlined, 'Categorias', 'Categories'),
      (Icons.place_outlined, 'Perto de você', 'Near you'),
      (Icons.favorite_border_rounded, 'Favoritos', 'Saved'),
    ],
  ),
  _Slide(
    icon: Icons.chat_bubble_rounded,
    titlePt: 'Converse e negocie',
    titleEn: 'Chat and negotiate',
    bodyPt:
        'Tire dúvidas, faça ofertas e receba respostas em tempo real, direto no app.',
    bodyEn: 'Ask questions, make offers and get replies in real time, in the app.',
    chips: [
      (Icons.bolt_rounded, 'Tempo real', 'Real time'),
      (Icons.local_offer_outlined, 'Ofertas', 'Offers'),
      (Icons.notifications_none_rounded, 'Avisos', 'Alerts'),
    ],
  ),
  _Slide(
    icon: Icons.add_a_photo_rounded,
    titlePt: 'Venda em poucos minutos',
    titleEn: 'Sell in minutes',
    bodyPt:
        'Tire fotos, escolha a categoria e publique. Acompanhe seus anúncios e pedidos.',
    bodyEn:
        'Snap photos, pick a category and publish. Track your listings and orders.',
    chips: [
      (Icons.photo_camera_outlined, 'Fotos', 'Photos'),
      (Icons.sell_outlined, 'Anúncios', 'Listings'),
      (Icons.inventory_2_outlined, 'Pedidos', 'Orders'),
    ],
  ),
  _Slide(
    icon: Icons.verified_user_rounded,
    titlePt: 'Compre com segurança',
    titleEn: 'Buy with confidence',
    bodyPt:
        'Vendedores verificados e pagamento em ambiente protegido, sem dados de cartão no app.',
    bodyEn:
        'Verified sellers and protected checkout, with no card data handled in the app.',
    chips: [
      (Icons.badge_outlined, 'Verificados', 'Verified'),
      (Icons.lock_outline_rounded, 'Pix e cartão', 'Pix and card'),
      (Icons.local_shipping_outlined, 'Entrega', 'Delivery'),
    ],
  ),
];

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});
  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _pages = PageController();
  int _index = 0;

  bool get _last => _index == _slides.length - 1;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _next() {
    final reduce = MediaQuery.of(context).disableAnimations;
    _pages.nextPage(
      duration: reduce ? Duration.zero : const Duration(milliseconds: 320),
      curve: Curves.easeOutCubic,
    );
  }

  Future<void> _finish(String destination) async {
    final router = GoRouter.of(context);
    await context.read<MarketliftState>().completeOnboarding();
    router.go('/');
    if (destination != '/') router.push(destination);
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
              child: Row(
                children: [
                  const Flexible(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Brand(size: 16),
                    ),
                  ),
                  const Spacer(),
                  _LanguageToggle(state: state),
                  const SizedBox(width: 2),
                  if (!_last)
                    TextButton(
                      onPressed: () => _finish('/'),
                      child: Text(state.t('Pular', 'Skip')),
                    ),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _pages,
                itemCount: _slides.length,
                onPageChanged: (value) => setState(() => _index = value),
                itemBuilder: (context, position) =>
                    _SlideView(slide: _slides[position], state: state),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _Dots(count: _slides.length, index: _index),
                  const SizedBox(height: 18),
                  if (_last) ...[
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: () => _finish('/register'),
                        child: Text(state.t('Criar conta', 'Create account')),
                      ),
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton(
                        onPressed: () => _finish('/sign-in'),
                        child: Text(state.t('Entrar', 'Sign in')),
                      ),
                    ),
                    TextButton(
                      onPressed: () => _finish('/'),
                      child: Text(
                        state.t('Explorar como visitante', 'Browse as a guest'),
                      ),
                    ),
                  ] else
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: _next,
                        child: Text(state.t('Continuar', 'Continue')),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SlideView extends StatelessWidget {
  const _SlideView({required this.slide, required this.state});
  final _Slide slide;
  final MarketliftState state;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) => SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: constraints.maxHeight),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 132,
                height: 132,
                decoration: BoxDecoration(
                  color: context.tint,
                  shape: BoxShape.circle,
                  border: Border.all(color: context.line),
                ),
                child: Center(
                  child: Container(
                    width: 84,
                    height: 84,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [Color(0xFF2578FF), electricDark],
                      ),
                      borderRadius: BorderRadius.circular(26),
                    ),
                    child: Icon(
                      slide.icon,
                      size: 40,
                      color: const Color(0xFFFFA51F),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 28),
              Text(
                state.t(slide.titlePt, slide.titleEn),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.4,
                  height: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                state.t(slide.bodyPt, slide.bodyEn),
                textAlign: TextAlign.center,
                style: TextStyle(color: context.muted, fontSize: 15, height: 1.5),
              ),
              const SizedBox(height: 22),
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final chip in slide.chips)
                    _FeatureChip(
                      icon: chip.$1,
                      label: state.t(chip.$2, chip.$3),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FeatureChip extends StatelessWidget {
  const _FeatureChip({required this.icon, required this.label});
  final IconData icon;
  final String label;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    decoration: BoxDecoration(
      color: context.raised,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: context.line),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: context.brand),
        const SizedBox(width: 6),
        Text(
          label,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ],
    ),
  );
}

class _Dots extends StatelessWidget {
  const _Dots({required this.count, required this.index});
  final int count;
  final int index;
  @override
  Widget build(BuildContext context) => Semantics(
    label: '${index + 1} / $count',
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < count; i++)
          AnimatedContainer(
            duration: const Duration(milliseconds: 220),
            margin: const EdgeInsets.symmetric(horizontal: 3),
            width: i == index ? 22 : 8,
            height: 8,
            decoration: BoxDecoration(
              color: i == index ? accent : context.line,
              borderRadius: BorderRadius.circular(999),
            ),
          ),
      ],
    ),
  );
}

class _LanguageToggle extends StatelessWidget {
  const _LanguageToggle({required this.state});
  final MarketliftState state;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(
      color: context.raised,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: context.line),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final code in const ['pt', 'en'])
          Semantics(
            button: true,
            selected: state.language == code,
            label: code == 'pt' ? 'Português' : 'English',
            child: InkWell(
              borderRadius: BorderRadius.circular(999),
              onTap: () => state.setLanguage(code),
              child: Container(
                constraints: const BoxConstraints(minWidth: 40, minHeight: 32),
                alignment: Alignment.center,
                padding: const EdgeInsets.symmetric(horizontal: 8),
                decoration: BoxDecoration(
                  color: state.language == code ? accent : Colors.transparent,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  code.toUpperCase(),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: state.language == code ? deepNavy : context.muted,
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}
