import 'dart:async';

import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../core/category_photos.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'account_management.dart';

class CategoryPhoto extends StatelessWidget {
  const CategoryPhoto(this.id, {super.key});
  final String id;

  @override
  Widget build(BuildContext context) {
    final url = categoryPhotoUrl(id);
    if (url == null) return const SizedBox(height: 58);
    return ExcludeSemantics(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: CachedNetworkImage(
          imageUrl: url,
          width: 58,
          height: 58,
          fit: categoryPhotoSources[id]!.startsWith('/')
              ? BoxFit.cover
              : BoxFit.contain,
          errorWidget: (_, _, _) => const SizedBox(height: 58),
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
    _recent ??= context.read<MarketliftState>().repository.recent();
    _featured ??= context.read<MarketliftState>().repository.featured();
    _categoriesFuture ??= context
        .read<MarketliftState>()
        .repository
        .categories();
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
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: navy,
              borderRadius: BorderRadius.circular(24),
            ),
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: Image.asset(
                        'assets/brand/mark.png',
                        width: 36,
                        height: 36,
                        filterQuality: FilterQuality.high,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        app.t('Perto de você', 'Near you'),
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(
                  app.t(
                    'Compra e venda local, de forma mais simples',
                    'Local buying and selling, made simpler',
                  ),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 24,
                    height: 1.15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  app.t(
                    'Encontre ótimas ofertas de pessoas e empresas perto de você.',
                    'Find great offers from people and businesses near you.',
                  ),
                  style: const TextStyle(
                    color: Color(0xFFE2E8F0),
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 14),
                Semantics(
                  label: app.t('Pesquisar anúncios', 'Search listings'),
                  button: true,
                  child: InkWell(
                    onTap: () => context.go('/search'),
                    borderRadius: BorderRadius.circular(16),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 13,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.search, color: electric),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              app.t(
                                'O que você está procurando?',
                                'What are you looking for?',
                              ),
                              style: const TextStyle(color: muted),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final chip in [
                      ('iPhone 15', '/search?q=iPhone+15'),
                      ('Honda Civic', '/search?q=Honda+Civic'),
                      (
                        app.t('Imóveis', 'Property'),
                        '/search?category=property',
                      ),
                      ('Samsung S24', '/search?q=Samsung+S24'),
                    ])
                      Material(
                        color: Colors.white.withValues(alpha: 0.12),
                        shape: const StadiumBorder(
                          side: BorderSide(color: Color(0x33FFFFFF)),
                        ),
                        child: InkWell(
                          customBorder: const StadiumBorder(),
                          onTap: () => context.go(chip.$2),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 7,
                            ),
                            child: Text(
                              chip.$1,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 12,
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          SectionHeading(app.t('Categorias', 'Categories')),
          AsyncPanel<List<Map<String, dynamic>>>(
            future: _categoriesFuture!,
            builder: (context, categories) {
              final available = categories
                  .where((item) => item['active'] != false)
                  .toList();
              if (available.isEmpty) return const SizedBox.shrink();
              return SizedBox(
                height: 110,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: available.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (context, index) {
                    final item = available[index];
                    final key = textOf(item['id']);
                    final label = textOf(item['name']);
                    return SizedBox(
                      width: 92,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(13),
                        onTap: () => context.go(
                          '/search?category=${Uri.encodeQueryComponent(key)}',
                        ),
                        child: Semantics(
                          button: true,
                          label: label,
                          child: Column(
                            children: [
                              CategoryPhoto(key),
                              const SizedBox(height: 7),
                              Text(
                                label,
                                maxLines: 2,
                                textAlign: TextAlign.center,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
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
          const SizedBox(height: 22),
          SectionHeading(
            app.t('Em destaque', 'Featured'),
            action: app.t('Ver todos', 'See all'),
            onTap: () => context.go('/search'),
          ),
          AsyncPanel<List<MarketListing>>(
            future: _featured!,
            builder: (context, listings) => listings.isEmpty
                ? const SizedBox.shrink()
                : ListingGrid(listings, publicTranslation: true),
          ),
          const SizedBox(height: 25),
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
                : ListingGrid(listings, publicTranslation: true),
          ),
        ],
      ),
    );
  }
}

class SearchScreen extends StatefulWidget {
  const SearchScreen({
    super.key,
    this.initialCategory = '',
    this.criteria = const {},
  });
  final Map<String, String> criteria;
  final String initialCategory;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  Future<List<Map<String, dynamic>>>? _statesFuture;
  final _query = TextEditingController();
  final _city = TextEditingController();
  final _minPrice = TextEditingController();
  final _maxPrice = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  final _items = <MarketListing>[];
  Future<List<Map<String, dynamic>>>? _categoriesFuture;
  String _category = '';
  String _state = '';
  String _sort = 'newest';
  String _sellerType = '';
  bool _verifiedOnly = false;
  double? _latitude;
  double? _longitude;
  double _radiusKm = 25;
  bool _locating = false;
  String? _cursor;
  String? _error;
  bool _loading = false;
  int _searchGeneration = 0;

  @override
  void initState() {
    super.initState();
    _category = widget.initialCategory;
    _query.text = widget.criteria['q'] ?? '';
    _city.text = widget.criteria['city'] ?? '';
    _state = widget.criteria['state'] ?? '';
    _sort = widget.criteria['sort'] ?? 'newest';
    _sellerType = widget.criteria['sellerType'] ?? '';
    _verifiedOnly = widget.criteria['verifiedOnly'] == 'true';
    _minPrice.text = widget.criteria['minPrice'] ?? '';
    _maxPrice.text = widget.criteria['maxPrice'] ?? '';
    _latitude = double.tryParse(widget.criteria['latitude'] ?? '');
    _longitude = double.tryParse(widget.criteria['longitude'] ?? '');
    _radiusKm = (double.tryParse(widget.criteria['radiusKm'] ?? '') ?? 25)
        .clamp(5, 100);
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
    _categoriesFuture ??= context
        .read<MarketliftState>()
        .repository
        .categories();
    _statesFuture ??= context.read<MarketliftState>().repository.brazilStates();
  }

  // Brazil's complete 27-UF catalog comes from the API.
  @override
  void didUpdateWidget(covariant SearchScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialCategory == widget.initialCategory &&
        oldWidget.criteria.toString() == widget.criteria.toString())
      return;
    _query.text = widget.criteria['q'] ?? '';
    _city.text = widget.criteria['city'] ?? '';
    _state = widget.criteria['state'] ?? '';
    _sort = widget.criteria['sort'] ?? 'newest';
    _sellerType = widget.criteria['sellerType'] ?? '';
    _verifiedOnly = widget.criteria['verifiedOnly'] == 'true';
    _minPrice.text = widget.criteria['minPrice'] ?? '';
    _maxPrice.text = widget.criteria['maxPrice'] ?? '';
    _latitude = double.tryParse(widget.criteria['latitude'] ?? '');
    _longitude = double.tryParse(widget.criteria['longitude'] ?? '');
    _radiusKm = (double.tryParse(widget.criteria['radiusKm'] ?? '') ?? 25)
        .clamp(5, 100);
    _category = widget.initialCategory;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) load(reset: true);
    });
  }

  Future<void> useCurrentLocation() async {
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
      await load(reset: true);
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
        minPrice: double.tryParse(_minPrice.text.replaceAll(',', '.')),
        maxPrice: double.tryParse(_maxPrice.text.replaceAll(',', '.')),
        sellerType: _sellerType,
        verifiedOnly: _verifiedOnly,
        cursor: requestedCursor,
      );
      // Slow, old responses cannot replace newer filter/search results.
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
    _minPrice.dispose();
    _maxPrice.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Column(
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 8),
          color: Theme.of(context).scaffoldBackgroundColor,
          child: Column(
            children: [
              TextField(
                controller: _query,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  hintText: app.t(
                    'Buscar produtos, marcas...',
                    'Search products, brands...',
                  ),
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: IconButton(
                    tooltip: app.t('Limpar busca', 'Clear search'),
                    icon: const Icon(Icons.close),
                    onPressed: () {
                      _query.clear();
                      load(reset: true);
                    },
                  ),
                ),
                onSubmitted: (_) => load(reset: true),
                onChanged: (_) {
                  _debounce?.cancel();
                  _debounce = Timer(
                    const Duration(milliseconds: 380),
                    () => load(reset: true),
                  );
                },
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton.icon(
                  icon: const Icon(Icons.bookmark_add_outlined),
                  label: Text(app.t('Salvar busca', 'Save search')),
                  onPressed: () async {
                    if (!app.signedIn) {
                      context.push('/sign-in');
                      return;
                    }
                    await Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (c) => ActionForm(
                          title: app.t('Salvar busca', 'Save search'),
                          fields: const ['name'],
                          initial: {'name': _query.text},
                          labels: const {'name': 'Nome / Name'},
                          validators: {'name': requiredText},
                          submit: (v) async {
                            await app.repository.saveSearch(v['name']!.trim(), {
                              'q': _query.text.trim(),
                              'category': _category,
                              'state': _state,
                              'city': _city.text.trim(),
                              'sort': _sort,
                              'sellerType': _sellerType,
                              if (_verifiedOnly) 'verifiedOnly': 'true',
                              if (_minPrice.text.trim().isNotEmpty)
                                'minPrice': _minPrice.text.trim(),
                              if (_maxPrice.text.trim().isNotEmpty)
                                'maxPrice': _maxPrice.text.trim(),
                              'countryCode': app.countryCode,
                              if (_latitude != null) 'latitude': _latitude,
                              if (_longitude != null) 'longitude': _longitude,
                              if (_latitude != null) 'radiusKm': _radiusKm,
                            });
                            if (c.mounted) Navigator.pop(c);
                          },
                        ),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 9),
              FutureBuilder<List<Map<String, dynamic>>>(
                future: _categoriesFuture,
                builder: (context, snapshot) => SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      FilterChip(
                        label: Text(
                          app.t('Todas as categorias', 'All categories'),
                        ),
                        selected: _category.isEmpty,
                        onSelected: (_) {
                          setState(() => _category = '');
                          load(reset: true);
                        },
                      ),
                      const SizedBox(width: 7),
                      ...((snapshot.data ?? const <Map<String, dynamic>>[])
                          .where((item) => item['active'] != false)
                          .map((item) {
                            final id = textOf(item['id']);
                            return Padding(
                              padding: const EdgeInsets.only(right: 7),
                              child: FilterChip(
                                label: Text(textOf(item['name'])),
                                selected: _category == id,
                                onSelected: (_) {
                                  setState(() => _category = id);
                                  load(reset: true);
                                },
                              ),
                            );
                          })),
                    ],
                  ),
                ),
              ),
              Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    size: 17,
                    color: Colors.blueGrey,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: FutureBuilder<List<Map<String, dynamic>>>(
                      future: _statesFuture,
                      builder: (context, snapshot) {
                        final options =
                            snapshot.data ?? const <Map<String, dynamic>>[];
                        return DropdownButton<String>(
                          isExpanded: true,
                          value: _state,
                          underline: const SizedBox.shrink(),
                          hint: Text(app.t('Estados', 'States')),
                          items: [
                            const DropdownMenuItem(
                              value: '',
                              child: Text('Brasil'),
                            ),
                            ...options.map(
                              (row) => DropdownMenuItem(
                                value: textOf(row['code']),
                                child: Text(
                                  textOf(row['name']),
                                  overflow: TextOverflow.ellipsis,
                                  maxLines: 1,
                                ),
                              ),
                            ),
                          ],
                          onChanged: snapshot.hasData
                              ? (value) {
                                  setState(() {
                                    _state = value ?? '';
                                    _city.clear();
                                    _latitude = null;
                                    _longitude = null;
                                  });
                                  load(reset: true);
                                }
                              : null,
                        );
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButton<String>(
                      isExpanded: true,
                      value: _sort,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(
                          value: 'newest',
                          child: Text('Recentes'),
                        ),
                        DropdownMenuItem(
                          value: 'price_asc',
                          child: Text('Menor preço'),
                        ),
                        DropdownMenuItem(
                          value: 'price_desc',
                          child: Text('Maior preço'),
                        ),
                      ],
                      onChanged: (value) {
                        setState(() => _sort = value ?? 'newest');
                        load(reset: true);
                      },
                    ),
                  ),
                ],
              ),
              TextField(
                controller: _city,
                textCapitalization: TextCapitalization.words,
                decoration: InputDecoration(
                  labelText: app.t('Cidade (opcional)', 'City (optional)'),
                  prefixIcon: const Icon(Icons.location_city_outlined),
                ),
                onSubmitted: (_) => load(reset: true),
                onChanged: (_) {
                  _latitude = null;
                  _longitude = null;
                  _debounce?.cancel();
                  _debounce = Timer(
                    const Duration(milliseconds: 450),
                    () => load(reset: true),
                  );
                },
              ),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _minPrice,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: app.t('Preço mín.', 'Min price'),
                      ),
                      onSubmitted: (_) => load(reset: true),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: _maxPrice,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: app.t('Preço máx.', 'Max price'),
                      ),
                      onSubmitted: (_) => load(reset: true),
                    ),
                  ),
                ],
              ),
              DropdownButton<String>(
                isExpanded: true,
                value: _sellerType,
                underline: const SizedBox.shrink(),
                items: [
                  DropdownMenuItem(
                    value: '',
                    child: Text(app.t('Todos os vendedores', 'All sellers')),
                  ),
                  DropdownMenuItem(
                    value: 'individual',
                    child: Text(app.t('Particular', 'Individual')),
                  ),
                  DropdownMenuItem(
                    value: 'business',
                    child: Text(app.t('Loja', 'Business')),
                  ),
                ],
                onChanged: (value) {
                  setState(() => _sellerType = value ?? '');
                  load(reset: true);
                },
              ),
              FilterChip(
                label: Text(
                  app.t('Somente verificados', 'Verified sellers only'),
                ),
                selected: _verifiedOnly,
                onSelected: (value) {
                  setState(() => _verifiedOnly = value);
                  load(reset: true);
                },
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  OutlinedButton.icon(
                    onPressed: _locating ? null : useCurrentLocation,
                    icon: _locating
                        ? const SizedBox(
                            width: 17,
                            height: 17,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.my_location),
                    label: Text(app.t('Perto de mim', 'Near me')),
                  ),
                  if (_latitude != null)
                    InputChip(
                      label: Text(
                        app.t('Localização ativa', 'Location active'),
                      ),
                      onDeleted: () {
                        setState(() {
                          _latitude = null;
                          _longitude = null;
                        });
                        load(reset: true);
                      },
                    ),
                ],
              ),
              if (_latitude != null)
                Column(
                  children: [
                    Text(
                      app.t(
                        'Raio: ${_radiusKm.round()} km',
                        'Radius: ${_radiusKm.round()} km',
                      ),
                    ),
                    Slider(
                      value: _radiusKm,
                      min: 5,
                      max: 100,
                      divisions: 19,
                      label: '${_radiusKm.round()} km',
                      onChanged: (value) => setState(() => _radiusKm = value),
                      onChangeEnd: (_) => load(reset: true),
                    ),
                  ],
                ),
            ],
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => load(reset: true),
            child: ListView(
              controller: _scroll,
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 25),
              children: [
                if (_items.isNotEmpty)
                  ListingGrid(_items, publicTranslation: true),
                if (_loading)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: CircularProgressIndicator(),
                    ),
                  ),
                if (_error != null)
                  Center(
                    child: Column(
                      children: [
                        Text(_error!),
                        TextButton(
                          onPressed: () => load(reset: true),
                          child: Text(app.t('Tentar novamente', 'Try again')),
                        ),
                      ],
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
          ? Center(
              child: FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(
                  app.t(
                    'Entrar para ver seus salvos',
                    'Sign in to see saved listings',
                  ),
                ),
              ),
            )
          : RefreshIndicator(
              onRefresh: () async {
                setState(() => _future = app.repository.saved());
                await _future;
              },
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  SectionHeading(app.t('Seus favoritos', 'Your favorites')),
                  AsyncPanel<List<MarketListing>>(
                    future: _future!,
                    builder: (context, listings) =>
                        listings
                            .where((item) => app.savedIds.contains(item.id))
                            .isEmpty
                        ? emptyState(
                            context,
                            Icons.favorite_border,
                            app.t('Nenhum anúncio salvo', 'No saved listings'),
                            app.t(
                              'Toque no coração para salvar anúncios.',
                              'Tap the heart to save listings.',
                            ),
                          )
                        : ListingGrid(
                            listings
                                .where((item) => app.savedIds.contains(item.id))
                                .toList(),
                          ),
                  ),
                ],
              ),
            ),
    );
  }
}
