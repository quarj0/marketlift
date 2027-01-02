import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

IconData _categoryIcon(String id) => switch (id) {
  'electronics' => Icons.devices_rounded,
  'vehicles' => Icons.directions_car_rounded,
  'properties' => Icons.apartment_rounded,
  'fashion' => Icons.checkroom_rounded,
  'home' => Icons.chair_outlined,
  'jobs' => Icons.work_outline_rounded,
  'services' => Icons.handyman_outlined,
  _ => Icons.category_outlined,
};

class NotificationBell extends StatelessWidget {
  const NotificationBell({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Tooltip(
      message: app.t('Notificações', 'Notifications'),
      child: Material(
        color: context.colors.surface,
        shape: CircleBorder(side: BorderSide(color: context.line)),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () => context.push('/notifications'),
          child: SizedBox(
            width: 44,
            height: 44,
            child: Center(
              child: app.unreadNotifications > 0
                  ? Badge.count(
                      count: app.unreadNotifications,
                      backgroundColor: accent,
                      textColor: deepNavy,
                      child: const Icon(Icons.notifications_none_rounded),
                    )
                  : const Icon(Icons.notifications_none_rounded),
            ),
          ),
        ),
      ),
    );
  }
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Future<List<MarketListing>>? _recent;
  Future<List<MarketListing>>? _featured;
  Future<List<Map<String, dynamic>>>? _categoriesFuture;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final repo = context.read<MarketliftState>().repository;
    _recent ??= repo.recent();
    _featured ??= repo.featured();
    _categoriesFuture ??= repo.categories();
  }

  Future<void> refresh() async {
    final repo = context.read<MarketliftState>().repository;
    setState(() {
      _recent = repo.recent();
      _featured = repo.featured();
      _categoriesFuture = repo.categories();
    });
    await Future.wait([_recent!, _featured!, _categoriesFuture!]);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return RefreshIndicator(
      onRefresh: refresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
        children: [
          Row(
            children: [
              const Expanded(child: Align(
                alignment: Alignment.centerLeft,
                child: Brand(),
              )),
              const NotificationBell(),
            ],
          ),
          const SizedBox(height: 18),
          _SearchPill(
            label: app.t(
              'O que você está procurando?',
              'What are you looking for?',
            ),
            onTap: () => context.go('/search'),
          ),
          const SizedBox(height: 16),
          _HeroCard(app: app),
          const SizedBox(height: 26),
          SectionHeading(
            app.t('Categorias', 'Categories'),
            action: app.t('Ver todas', 'See all'),
            onTap: () => context.go('/search'),
          ),
          AsyncPanel<List<Map<String, dynamic>>>(
            future: _categoriesFuture!,
            builder: (context, categories) {
              final available = categories
                  .where((item) => item['active'] != false)
                  .toList();
              if (available.isEmpty) return const SizedBox.shrink();
              return SizedBox(
                height: 96,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: available.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (context, index) {
                    final item = available[index];
                    final key = textOf(item['id']);
                    final label = textOf(item['name']);
                    return Semantics(
                      button: true,
                      label: label,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: () => context.go(
                          '/search?category=${Uri.encodeQueryComponent(key)}',
                        ),
                        child: Container(
                          width: 84,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: context.colors.surface,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: context.line),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              CategoryArtwork(
                                key,
                                size: 36,
                                radius: 12,
                                fallbackIcon: _categoryIcon(key),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                label,
                                maxLines: 2,
                                textAlign: TextAlign.center,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  height: 1.2,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          ),
          const SizedBox(height: 26),
          AsyncPanel<List<MarketListing>>(
            future: _featured!,
            builder: (context, listings) {
              if (listings.isEmpty) return const SizedBox.shrink();
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeading(
                    app.t('Em destaque', 'Featured'),
                    action: app.t('Ver todos', 'See all'),
                    onTap: () => context.go('/search'),
                  ),
                  SizedBox(
                    height: 250,
                    child: ListView.separated(
                      clipBehavior: Clip.none,
                      scrollDirection: Axis.horizontal,
                      itemCount: listings.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 12),
                      itemBuilder: (_, index) => SizedBox(
                        width: 176,
                        child: ListingTile(listings[index]),
                      ),
                    ),
                  ),
                  const SizedBox(height: 26),
                ],
              );
            },
          ),
          SectionHeading(
            app.t('Anúncios recentes', 'Just listed'),
            action: app.t('Explorar', 'Explore'),
            onTap: () => context.go('/search'),
          ),
          AsyncPanel<List<MarketListing>>(
            future: _recent!,
            builder: (context, listings) => listings.isEmpty
                ? emptyState(
                    context,
                    Icons.inventory_2_outlined,
                    app.t('Nenhum anúncio ainda', 'No listings yet'),
                    app.t('Volte em breve.', 'Check again soon.'),
                  )
                : ListingGrid(listings),
          ),
        ],
      ),
    );
  }
}

class _SearchPill extends StatelessWidget {
  const _SearchPill({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    child: Material(
      color: context.colors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: context.line),
      ),
      child: InkWell(
        customBorder: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
        ),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
          child: Row(
            children: [
              Icon(Icons.search_rounded, color: context.brand),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: context.muted, fontSize: 15),
                ),
              ),
              Icon(Icons.tune_rounded, color: context.muted, size: 20),
            ],
          ),
        ),
      ),
    ),
  );
}

class _HeroCard extends StatelessWidget {
  const _HeroCard({required this.app});
  final MarketliftState app;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(24),
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFF0B63F6), Color(0xFF082F78)],
      ),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          app.t(
            'Compre e venda com confiança',
            'Buy and sell with confidence',
          ),
          style: const TextStyle(
            color: Colors.white,
            fontSize: 24,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.6,
            height: 1.15,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          app.t(
            'Vendedores verificados e pagamento protegido em todo o Brasil.',
            'Verified sellers and protected checkout across Brazil.',
          ),
          style: const TextStyle(
            color: Color(0xFFDBEAFF),
            fontSize: 13.5,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            FilledButton.icon(
              onPressed: () => context.go('/sell'),
              style: FilledButton.styleFrom(
                backgroundColor: accent,
                foregroundColor: deepNavy,
                minimumSize: const Size(0, 46),
              ),
              icon: const Icon(Icons.add_rounded),
              label: Text(app.t('Anunciar', 'Post a listing')),
            ),
            OutlinedButton(
              onPressed: () => context.go('/search'),
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: const BorderSide(color: Color(0x66FFFFFF)),
                minimumSize: const Size(0, 46),
              ),
              child: Text(app.t('Explorar', 'Browse')),
            ),
          ],
        ),
      ],
    ),
  );
}

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key, this.initialCategory = ''});
  final String initialCategory;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  Future<List<Map<String, dynamic>>>? _statesFuture;
  final _query = TextEditingController();
  final _city = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  final _items = <MarketListing>[];
  Future<List<Map<String, dynamic>>>? _categoriesFuture;
  String _category = '';
  String _state = '';
  String _sort = 'newest';
  double? _latitude;
  double? _longitude;
  double _radiusKm = 25;
  bool _locating = false;
  String? _cursor;
  String? _error;
  bool _loading = false;
  int _searchGeneration = 0;

  int get _activeFilters =>
      (_state.isNotEmpty ? 1 : 0) +
      (_city.text.trim().isNotEmpty ? 1 : 0) +
      (_latitude != null ? 1 : 0) +
      (_sort != 'newest' ? 1 : 0);

  @override
  void initState() {
    super.initState();
    _category = widget.initialCategory;
    WidgetsBinding.instance.addPostFrameCallback((_) => load(reset: true));
    _scroll.addListener(() {
      if (_scroll.position.extentAfter < 320 && !_loading && _cursor != null) {
        load();
      }
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final repo = context.read<MarketliftState>().repository;
    _categoriesFuture ??= repo.categories();
    _statesFuture ??= repo.brazilStates();
  }

  @override
  void didUpdateWidget(covariant SearchScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialCategory == widget.initialCategory) return;
    _category = widget.initialCategory;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) load(reset: true);
    });
  }

  Future<void> locate() async {
    if (_locating) return;
    setState(() => _locating = true);
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw Exception('Turn on location services and try again.');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw Exception(
          'Location permission was not granted. '
          'You can continue searching by state and city.',
        );
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (!mounted) return;
      setState(() {
        _latitude = position.latitude;
        _longitude = position.longitude;
        _state = '';
        _city.clear();
      });
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> load({bool reset = false}) async {
    // New searches supersede in-flight requests. Pagination, however, must
    // never issue two requests for the same cursor.
    if (!mounted || (!reset && _loading)) return;
    final generation = reset ? ++_searchGeneration : _searchGeneration;
    final requestedCursor = reset ? null : _cursor;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _items.clear();
        _cursor = null;
      }
    });
    try {
      final page = await context.read<MarketliftState>().repository.search(
        q: _query.text,
        category: _category,
        state: _state,
        city: _city.text,
        latitude: _latitude,
        longitude: _longitude,
        radiusKm: _radiusKm,
        sort: _sort,
        cursor: requestedCursor,
      );
      if (!mounted || generation != _searchGeneration) return;
      setState(() {
        _items.addAll(
          page.items.where(
            (item) => !_items.any((entry) => entry.id == item.id),
          ),
        );
        _cursor = page.cursor;
      });
    } catch (error) {
      if (mounted && generation == _searchGeneration) {
        setState(() => _error = error.toString());
      }
    } finally {
      if (mounted && generation == _searchGeneration) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    _city.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _openFilters() {
    final app = context.read<MarketliftState>();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setSheet) {
          void update(VoidCallback change) {
            setState(change);
            setSheet(() {});
          }

          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              0,
              20,
              MediaQuery.viewInsetsOf(sheet).bottom + 20,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          app.t('Filtros', 'Filters'),
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () => update(() {
                          _state = '';
                          _sort = 'newest';
                          _latitude = null;
                          _longitude = null;
                          _city.clear();
                        }),
                        child: Text(app.t('Limpar', 'Reset')),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    app.t('Ordenar por', 'Sort by'),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final option in [
                        ('newest', app.t('Recentes', 'Newest')),
                        ('price_asc', app.t('Menor preço', 'Lowest price')),
                        ('price_desc', app.t('Maior preço', 'Highest price')),
                      ])
                        ChoiceChip(
                          label: Text(option.$2),
                          selected: _sort == option.$1,
                          onSelected: (_) => update(() => _sort = option.$1),
                        ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  Text(
                    app.t('Localização', 'Location'),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  FutureBuilder<List<Map<String, dynamic>>>(
                    future: _statesFuture,
                    builder: (context, snapshot) {
                      final options =
                          snapshot.data ?? const <Map<String, dynamic>>[];
                      return DropdownButtonFormField<String>(
                        initialValue: _state,
                        isExpanded: true,
                        decoration: InputDecoration(
                          hintText: app.t('Estado', 'State'),
                          prefixIcon: const Icon(Icons.map_outlined),
                        ),
                        items: [
                          DropdownMenuItem(
                            value: '',
                            child: Text(app.t('Todo o Brasil', 'All Brazil')),
                          ),
                          ...options.map(
                            (row) => DropdownMenuItem(
                              value: textOf(row['code']),
                              child: Text(
                                textOf(row['name']),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ),
                        ],
                        onChanged: snapshot.hasData
                            ? (value) => update(() {
                                _state = value ?? '';
                                _latitude = null;
                                _longitude = null;
                              })
                            : null,
                      );
                    },
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _city,
                    textCapitalization: TextCapitalization.words,
                    decoration: InputDecoration(
                      labelText: app.t('Cidade (opcional)', 'City (optional)'),
                      prefixIcon: const Icon(Icons.location_city_outlined),
                    ),
                    onChanged: (_) {
                      _latitude = null;
                      _longitude = null;
                    },
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: _locating
                        ? null
                        : () async {
                            await locate();
                            setSheet(() {});
                          },
                    icon: _locating
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Icon(
                            _latitude != null
                                ? Icons.my_location_rounded
                                : Icons.near_me_outlined,
                          ),
                    label: Text(
                      _latitude != null
                          ? app.t('Localização ativa', 'Location active')
                          : app.t('Perto de mim', 'Near me'),
                    ),
                  ),
                  if (_latitude != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      app.t(
                        'Raio: ${_radiusKm.round()} km',
                        'Radius: ${_radiusKm.round()} km',
                      ),
                      style: TextStyle(color: sheet.muted),
                    ),
                    Slider(
                      value: _radiusKm,
                      min: 5,
                      max: 100,
                      divisions: 19,
                      label: '${_radiusKm.round()} km',
                      onChanged: (value) => update(() => _radiusKm = value),
                    ),
                  ],
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () {
                      Navigator.pop(sheet);
                      load(reset: true);
                    },
                    child: Text(app.t('Ver resultados', 'Show results')),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        PageHeader(app.t('Buscar', 'Search')),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _query,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: app.t(
                      'Buscar produtos, marcas...',
                      'Search products, brands...',
                    ),
                    prefixIcon: const Icon(Icons.search_rounded),
                    suffixIcon: _query.text.isEmpty
                        ? null
                        : IconButton(
                            tooltip: app.t('Limpar busca', 'Clear search'),
                            icon: const Icon(Icons.close_rounded),
                            onPressed: () {
                              _query.clear();
                              load(reset: true);
                            },
                          ),
                  ),
                  onSubmitted: (_) => load(reset: true),
                  onChanged: (_) {
                    setState(() {});
                    _debounce?.cancel();
                    _debounce = Timer(
                      const Duration(milliseconds: 380),
                      () => load(reset: true),
                    );
                  },
                ),
              ),
              const SizedBox(width: 10),
              Tooltip(
                message: app.t('Filtros', 'Filters'),
                child: Material(
                  color: _activeFilters > 0 ? context.brand : context.colors.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(color: context.line),
                  ),
                  child: InkWell(
                    customBorder: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    onTap: _openFilters,
                    child: SizedBox(
                      width: 54,
                      height: 54,
                      child: Center(
                        child: Badge(
                          isLabelVisible: _activeFilters > 0,
                          label: Text('$_activeFilters'),
                          backgroundColor: accent,
                          textColor: deepNavy,
                          child: Icon(
                            Icons.tune_rounded,
                            color: _activeFilters > 0
                                ? context.colors.onPrimary
                                : context.colors.onSurface,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 40,
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _categoriesFuture,
            builder: (context, snapshot) {
              final list = (snapshot.data ?? const <Map<String, dynamic>>[])
                  .where((item) => item['active'] != false)
                  .toList();
              return ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  ChoiceChip(
                    label: Text(app.t('Todas', 'All')),
                    selected: _category.isEmpty,
                    onSelected: (_) {
                      setState(() => _category = '');
                      load(reset: true);
                    },
                  ),
                  for (final item in list)
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: ChoiceChip(
                        avatar: CategoryArtwork(
                          textOf(item['id']),
                          size: 20,
                          radius: 5,
                          fallbackIcon: _categoryIcon(textOf(item['id'])),
                        ),
                        label: Text(textOf(item['name'])),
                        selected: _category == textOf(item['id']),
                        onSelected: (_) {
                          setState(() => _category = textOf(item['id']));
                          load(reset: true);
                        },
                      ),
                    ),
                ],
              );
            },
          ),
        ),
        const SizedBox(height: 6),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => load(reset: true),
            child: ListView(
              controller: _scroll,
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                if (_items.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Text(
                      app.t(
                        '${_items.length}${_cursor != null ? '+' : ''} resultados',
                        '${_items.length}${_cursor != null ? '+' : ''} results',
                      ),
                      style: TextStyle(color: context.muted, fontSize: 13),
                    ),
                  ),
                if (_items.isNotEmpty) ListingGrid(_items),
                if (_loading)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: CircularProgressIndicator.adaptive(),
                    ),
                  ),
                if (_error != null)
                  emptyState(
                    context,
                    Icons.cloud_off_rounded,
                    app.t('Algo deu errado', 'Something went wrong'),
                    _error!,
                    action: OutlinedButton(
                      onPressed: () => load(reset: true),
                      child: Text(app.t('Tentar novamente', 'Try again')),
                    ),
                  ),
                if (!_loading && _items.isEmpty && _error == null)
                  emptyState(
                    context,
                    Icons.search_off_rounded,
                    app.t('Nenhum resultado', 'No matches'),
                    app.t(
                      'Tente mudar sua busca ou filtros.',
                      'Try a different query or filters.',
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class SavedScreen extends StatefulWidget {
  const SavedScreen({super.key});
  @override
  State<SavedScreen> createState() => _SavedScreenState();
}

class _SavedScreenState extends State<SavedScreen> {
  Future<List<MarketListing>>? _future;
  String? _loadedForAccount;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      _future = app.signedIn
          ? app.repository.saved()
          : Future.value(<MarketListing>[]);
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Anúncios salvos', 'Saved listings'))),
      body: !app.signedIn
          ? SignInPrompt(
              icon: Icons.favorite_border_rounded,
              title: app.t('Seus favoritos', 'Your favorites'),
              description: app.t(
                'Entre para ver seus anúncios salvos.',
                'Sign in to see the listings you saved.',
              ),
            )
          : RefreshIndicator(
              onRefresh: () async {
                setState(() => _future = app.repository.saved());
                await _future;
              },
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AsyncPanel<List<MarketListing>>(
                    future: _future!,
                    builder: (context, listings) {
                      final visible = listings
                          .where((item) => app.savedIds.contains(item.id))
                          .toList();
                      return visible.isEmpty
                          ? emptyState(
                              context,
                              Icons.favorite_border_rounded,
                              app.t('Nenhum anúncio salvo', 'No saved listings'),
                              app.t(
                                'Toque no coração para salvar anúncios.',
                                'Tap the heart to save listings.',
                              ),
                            )
                          : ListingGrid(visible);
                    },
                  ),
                ],
              ),
            ),
    );
  }
}
