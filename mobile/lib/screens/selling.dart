import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../core/listing_media.dart';
import '../core/marketlift_api.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'category_attributes.dart';
import 'location_picker.dart';

class SellerDashboardScreen extends StatefulWidget {
  const SellerDashboardScreen({super.key});
  @override
  State<SellerDashboardScreen> createState() => _SellerDashboardScreenState();
}

class _SellerDashboardScreenState extends State<SellerDashboardScreen> {
  Future<List<MarketListing>>? future;
  Future<Map<String, dynamic>>? planFuture;
  String? _loadedForAccount;
  bool activating = false;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = null;
      planFuture = null;
    }
    if (!app.signedIn) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.storefront_outlined, size: 58, color: electric),
            const SizedBox(height: 12),
            Text(
              app.t(
                'Comece a vender no Marketlift',
                'Start selling on Marketlift',
              ),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => context.push('/sign-in'),
              child: Text(app.t('Entrar', 'Sign in')),
            ),
          ],
        ),
      );
    }
    if (app.account!.sellerId == null) {
      return Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.storefront_outlined,
                  color: electric,
                  size: 70,
                ),
                const SizedBox(height: 16),
                Text(
                  app.t(
                    'Ative sua conta de vendedor',
                    'Activate your seller account',
                  ),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  app.t(
                    'Publique fotos reais e informações claras sobre seus produtos.',
                    'Post real photos and clear descriptions of your items.',
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: activating
                      ? null
                      : () async {
                          setState(() => activating = true);
                          try {
                            await app.activateSelling();
                          } catch (error) {
                            if (context.mounted) showError(context, error);
                          } finally {
                            if (mounted) setState(() => activating = false);
                          }
                        },
                  child: Text(app.t('Ativar vendas', 'Activate selling')),
                ),
              ],
            ),
          ),
        ),
      );
    }
    future ??= app.repository.myListings();
    planFuture ??= app.repository.sellingSummary();
    return RefreshIndicator(
      onRefresh: () async {
        final next = app.repository.myListings();
        final plan = app.repository.sellingSummary();
        setState(() {
          future = next;
          planFuture = plan;
        });
        await next;
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Wrap(
            spacing: 8,
            children: [
              TextButton(
                onPressed: () => context.push('/seller-profile'),
                child: Text(app.t('Perfil da loja', 'Store profile')),
              ),
              TextButton(
                onPressed: () => context.push('/seller-settings'),
                child: Text(app.t('Preferências', 'Preferences')),
              ),
              TextButton(
                onPressed: () => context.push('/seller-reviews'),
                child: Text(app.t('Avaliações', 'Reviews')),
              ),
            ],
          ),
          TextButton(
            onPressed: () => context.push('/payment-verification'),
            child: Text(
              app.t(
                'Verificação para pagamentos',
                'Payment identity verification',
              ),
            ),
          ),
          TextButton(
            onPressed: () => context.push('/seller-payments'),
            child: Text(app.t('Recebimentos e saldo', 'Payouts and balance')),
          ),
          FutureBuilder<Map<String, dynamic>>(
            future: planFuture,
            builder: (context, snapshot) {
              final plan = objectOf(snapshot.data?['plan']);
              if (plan.isEmpty) return const SizedBox.shrink();
              final used = plan['used'] ?? 0;
              final limit = plan['limit'] ?? 0;
              return Card(
                child: ListTile(
                  title: Text(
                    '${textOf(plan['name'], 'Free')} · $used / $limit',
                  ),
                  subtitle: Text(
                    app.t(
                      'Este é o plano atual da conta. Comprar um plano dentro do app Android exige produtos do Google Play, que ainda não estão configurados.',
                      'This is the account’s current plan. Buying a plan inside the Android app requires Google Play products, which are not configured yet.',
                    ),
                  ),
                ),
              );
            },
          ),
          SectionHeading(app.t('Meus anúncios', 'My listings')),
          FilledButton.icon(
            onPressed: () async {
              final accountId = app.account?.id;
              await context.push('/sell/create');
              if (mounted && app.account?.id == accountId) {
                setState(() {
                  future = app.repository.myListings();
                });
              }
            },
            icon: const Icon(Icons.add),
            label: Text(app.t('Publicar anúncio', 'Post a listing')),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () => context.push('/seller-orders'),
            icon: const Icon(Icons.receipt_long_outlined),
            label: Text(app.t('Pedidos dos compradores', 'Buyer orders')),
          ),
          const SizedBox(height: 9),
          OutlinedButton.icon(
            onPressed: () => context.push('/seller-verification'),
            icon: const Icon(Icons.verified_user_outlined),
            label: Text(
              app.t('Verificação de identidade', 'Identity verification'),
            ),
          ),
          const SizedBox(height: 16),
          AsyncPanel<List<MarketListing>>(
            future: future!,
            builder: (context, listings) => listings.isEmpty
                ? emptyState(
                    context,
                    Icons.inventory_2_outlined,
                    app.t('Nenhum anúncio ainda', 'No listings yet'),
                    app.t(
                      'Publique seu primeiro anúncio.',
                      'Publish your first listing.',
                    ),
                  )
                : Column(
                    children: listings
                        .map(
                          (item) => Card(
                            child: Padding(
                              padding: const EdgeInsets.all(8),
                              child: Column(
                                children: [
                                  ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    leading: SizedBox(
                                      width: 66,
                                      height: 68,
                                      child: ListingPhoto(item.image),
                                    ),
                                    title: Text(
                                      item.title,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                    subtitle: Text(
                                      '${item.formattedPrice} · ${item.status}',
                                    ),
                                    onTap: () =>
                                        context.push('/listing/${item.slug}'),
                                  ),
                                  TextButton.icon(
                                    onPressed: () =>
                                        context.push('/sell/online/${item.id}'),
                                    icon: const Icon(
                                      Icons.shopping_bag_outlined,
                                    ),
                                    label: Text(
                                      app.t('Venda online', 'Online sales'),
                                    ),
                                  ),
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.end,
                                    children: [
                                      TextButton(
                                        onPressed: () async {
                                          final accountId = app.account?.id;
                                          await context.push(
                                            '/sell/edit/${item.id}',
                                          );
                                          if (mounted &&
                                              app.account?.id == accountId) {
                                            setState(() {
                                              future = app.repository
                                                  .myListings();
                                            });
                                          }
                                        },
                                        child: Text(app.t('Editar', 'Edit')),
                                      ),
                                      if (item.status == 'draft' ||
                                          item.status == 'paused')
                                        TextButton(
                                          onPressed: () =>
                                              change(item, 'publish'),
                                          child: Text(
                                            app.t('Publicar', 'Publish'),
                                          ),
                                        ),
                                      if (item.status == 'published')
                                        TextButton(
                                          onPressed: () =>
                                              change(item, 'pause'),
                                          child: Text(app.t('Pausar', 'Pause')),
                                        ),
                                      if (item.status == 'published')
                                        TextButton(
                                          onPressed: () => change(item, 'sold'),
                                          child: Text(app.t('Vendido', 'Sold')),
                                        ),
                                      TextButton(
                                        onPressed: () async {
                                          final confirmed = await showDialog<bool>(
                                            context: context,
                                            builder: (dialog) => AlertDialog(
                                              title: Text(
                                                app.t(
                                                  'Excluir anúncio',
                                                  'Delete listing',
                                                ),
                                              ),
                                              content: Text(
                                                app.t(
                                                  'Este anúncio sai da sua lista.',
                                                  'This listing leaves your list.',
                                                ),
                                              ),
                                              actions: [
                                                TextButton(
                                                  onPressed: () =>
                                                      Navigator.pop(
                                                        dialog,
                                                        false,
                                                      ),
                                                  child: Text(
                                                    app.t('Cancelar', 'Cancel'),
                                                  ),
                                                ),
                                                TextButton(
                                                  onPressed: () =>
                                                      Navigator.pop(
                                                        dialog,
                                                        true,
                                                      ),
                                                  child: Text(
                                                    app.t('Excluir', 'Delete'),
                                                  ),
                                                ),
                                              ],
                                            ),
                                          );
                                          if (confirmed == true && mounted) {
                                            try {
                                              await app.repository
                                                  .deleteListing(item.id);
                                              if (mounted) {
                                                setState(() {
                                                  future = app.repository
                                                      .myListings();
                                                });
                                              }
                                            } catch (error) {
                                              if (mounted) {
                                                showError(context, error);
                                              }
                                            }
                                          }
                                        },
                                        child: Text(app.t('Excluir', 'Delete')),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                        .toList(),
                  ),
          ),
        ],
      ),
    );
  }

  Future<void> change(MarketListing item, String action) async {
    try {
      final app = context.read<MarketliftState>();
      final accountId = app.account?.id;
      final repo = app.repository;
      await repo.listingStatus(item.id, action);
      if (mounted && app.account?.id == accountId) {
        setState(() {
          future = repo.myListings();
        });
      }
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }
}

class CreateListingScreen extends StatefulWidget {
  const CreateListingScreen({this.listingId, super.key});
  final String? listingId;
  @override
  State<CreateListingScreen> createState() => _CreateListingScreenState();
}

class _CreateListingScreenState extends State<CreateListingScreen> {
  final form = GlobalKey<FormState>();
  final title = TextEditingController();
  final description = TextEditingController();
  final price = TextEditingController();
  final city = TextEditingController();
  final state = TextEditingController(text: 'SP');
  final district = TextEditingController();
  Future<List<Map<String, dynamic>>>? statesFuture;
  Future<List<String>>? citiesFuture;
  Future<Map<String, dynamic>>? categoryDetailsFuture;
  Map<String, dynamic> categoryDetails = {};
  Map<String, dynamic> attributes = {};
  bool categoriesRequested = false;
  List<String> existingImages = [];
  Map<String, dynamic> verifiedLocation = {};
  String? listingCountryCode;
  Map<String, String>? originalLocation;
  String? originalStateSelection;
  String get locationCountry =>
      listingCountryCode ?? context.read<MarketliftState>().countryCode;
  String? loadError;
  List<XFile> photos = [];
  XFile? video;
  String existingVideo = '';
  bool removeVideo = false;
  List<Map<String, dynamic>> categories = [];
  String? category;
  String condition = '';
  bool negotiable = false;
  bool loading = false;
  bool publishing = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!categoriesRequested) {
      categoriesRequested = true;
      loadCategories();
    }
  }

  Future<void> loadCategories() async {
    setState(() {
      loading = true;
      loadError = null;
    });
    try {
      final repo = context.read<MarketliftState>().repository;
      final result = await repo.categories();
      if (widget.listingId != null) {
        final raw = await repo.ownedListing(widget.listingId!);
        if (!mounted) return;
        final location = objectOf(raw['location']);
        listingCountryCode = textOf(location['countryCode']);
        if (listingCountryCode!.isEmpty)
          throw MarketliftFailure(
            'This listing has no country. Reload it before editing.',
          );
        originalLocation = {
          for (final key in ['state', 'stateCode', 'city', 'district'])
            key: textOf(location[key]),
        };
        title.text = textOf(raw['title']);
        description.text = textOf(raw['description']);
        price.text = textOf(raw['price']);
        city.text = textOf(location['city']);
        state.text = locationCountry == 'BR'
            ? textOf(location['stateCode'])
            : textOf(location['state']);
        originalStateSelection = state.text;
        district.text = textOf(location['district']);
        category = textOf(raw['category']);
        condition = textOf(raw['condition']);
        negotiable = raw['negotiable'] == true;
        attributes = objectOf(raw['attributes']);
        existingImages = (raw['images'] as List<dynamic>? ?? [])
            .map((e) => '$e')
            .toList();
        existingVideo = textOf(raw['videoUrl']);
        removeVideo = false;
        categoryDetailsFuture = repo.categoryDetails(category!);
        categoryDetails = await categoryDetailsFuture!;
        if (!mounted) return;
      }
      if (widget.listingId == null && locationCountry != 'BR') state.text = '';
      statesFuture = repo.brazilStates(countryCode: locationCountry);
      citiesFuture = repo.brazilCities(
        state.text,
        countryCode: locationCountry,
      );
      if (mounted) {
        setState(() {
          categories = result.where((item) => item['active'] != false).toList();
        });
        if (categories.isNotEmpty && category == null) {
          selectCategory(textOf(categories.first['id']));
        }
      }
    } catch (error) {
      if (mounted) setState(() => loadError = error.toString());
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void selectCategory(String? id) {
    if (id == null || id.isEmpty) return;
    setState(() {
      category = id;
      condition = '';
      attributes = {};
      categoryDetails = {};
      categoryDetailsFuture = context
          .read<MarketliftState>()
          .repository
          .categoryDetails(id);
    });
  }

  List<Map<String, dynamic>> allCategories() {
    final values = <Map<String, dynamic>>[];
    void visit(List<Map<String, dynamic>> nodes, int depth) {
      for (final node in nodes) {
        if (node['active'] == false) continue;
        values.add({
          ...node,
          'displayName':
              '${List.filled(depth, '  ').join()}${textOf(node['name'])}',
        });
        visit(listOfObjects(node['subcategories']), depth + 1);
      }
    }

    visit(categories, 0);
    return values;
  }

  ListingPhotoLimits get photoLimits =>
      context.read<MarketliftState>().repository.photoLimits(category ?? '');

  Future<void> selectPhotos() async {
    try {
      final selected = await ImagePicker().pickMultiImage(
        imageQuality: 84,
        maxWidth: 1800,
      );
      if (!mounted || selected.isEmpty) return;
      final limit = photoLimits.maximum;
      if (selected.length > limit) {
        final app = context.read<MarketliftState>();
        showError(
          context,
          app.t(
            'Máximo de $limit fotos para esta categoria.',
            'Maximum $limit photos for this category.',
          ),
        );
        return;
      }
      setState(() => photos = selected);
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  Future<void> publish() async {
    if (!form.currentState!.validate() || publishing) return;
    final app = context.read<MarketliftState>();
    final limits = photoLimits;
    if (category == null ||
        !allCategories().any((item) => item['id'] == category)) {
      showError(
        context,
        app.t('Selecione uma categoria.', 'Select a category.'),
      );
      return;
    }
    if (!limits.accepts(
      photos.isEmpty ? existingImages.length : photos.length,
    )) {
      showError(
        context,
        app.t(
          'Escolha de ${limits.minimum} a ${limits.maximum} fotos.',
          'Choose ${limits.minimum} to ${limits.maximum} photos.',
        ),
      );
      return;
    }
    final optionalPrice =
        objectOf(categoryDetails['pricing'])['mode'] == 'optional';
    final amount = double.tryParse(price.text.replaceAll(',', '.'));
    if ((!optionalPrice && (amount == null || amount <= 0)) ||
        (optionalPrice && amount != null && amount < 0)) {
      showError(context, 'Enter a valid price.');
      return;
    }
    if (categoryDetails.isEmpty) {
      showError(context, 'Wait for the category fields to load.');
      return;
    }
    final locationChanged =
        originalLocation == null ||
        originalStateSelection != state.text.trim() ||
        originalLocation!['city'] != city.text.trim() ||
        originalLocation!['district'] != district.text.trim();
    if (locationCountry != 'BR' &&
        locationChanged &&
        verifiedLocation.isEmpty) {
      showError(context, 'Escolha uma localização / Choose a location');
      return;
    }
    setState(() => publishing = true);
    try {
      final item = await context.read<MarketliftState>().repository.publish(
        verifiedLocation: verifiedLocation,
        listingId: widget.listingId,
        listingCountryCode: listingCountryCode,
        existingImageCount: existingImages.length,
        title: title.text,
        description: description.text,
        price: amount ?? 0,
        priceOptional: optionalPrice,
        category: category!,
        city: city.text,
        state: verifiedLocation.isEmpty && state.text == originalStateSelection
            ? originalLocation!['state']!
            : textOf(verifiedLocation['state'], state.text),
        stateCode:
            verifiedLocation.isEmpty && state.text == originalStateSelection
            ? originalLocation!['stateCode']!
            : textOf(verifiedLocation['stateCode'], state.text),
        district: district.text,
        attributes: attributes,
        photos: photos,
        video: video,
        removeVideo: removeVideo && video == null,
        negotiable: negotiable,
        condition: condition,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            app.t(
              'Anúncio enviado com sucesso.',
              'Listing submitted successfully.',
            ),
          ),
        ),
      );
      context.go('/listing/${item.slug}');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => publishing = false);
    }
  }

  @override
  void dispose() {
    title.dispose();
    description.dispose();
    price.dispose();
    city.dispose();
    state.dispose();
    district.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final limits = photoLimits;
    final limit = limits.maximum;
    final minimum = limits.minimum;
    final rules = objectOf(categoryDetails['condition']);
    final conditionEnabled = rules['enabled'] == true;
    final conditionRequired = rules['required'] == true;
    final conditionOptions = rules['options'] is List
        ? (rules['options'] as List)
              .map((item) => textOf(item))
              .where((value) => value.isNotEmpty)
              .toList()
        : <String>[];
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.listingId == null
              ? app.t('Novo anúncio', 'New listing')
              : app.t('Editar anúncio', 'Edit listing'),
        ),
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 620),
          child: Form(
            key: form,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 38),
              children: [
                if (loadError != null)
                  TextButton(
                    onPressed: loadCategories,
                    child: Text(
                      '${app.t('Tentar novamente', 'Retry')}: $loadError',
                    ),
                  ),
                SectionHeading(
                  app.t('O que você vai vender?', 'What are you selling?'),
                ),
                TextFormField(
                  controller: title,
                  textCapitalization: TextCapitalization.sentences,
                  maxLength: 150,
                  decoration: InputDecoration(
                    labelText: app.t('Título do anúncio', 'Listing title'),
                  ),
                  validator: (v) => (v ?? '').trim().length < 5
                      ? 'Enter a descriptive title.'
                      : null,
                ),
                const SizedBox(height: 14),
                if (loading) const LinearProgressIndicator(),
                DropdownButtonFormField<String>(
                  key: ValueKey('category-$category-${categories.isEmpty}'),
                  initialValue:
                      allCategories().any((item) => item['id'] == category)
                      ? category
                      : null,
                  isExpanded: true,
                  decoration: InputDecoration(
                    labelText: app.t('Categoria', 'Category'),
                  ),
                  items: allCategories()
                      .map(
                        (item) => DropdownMenuItem(
                          value: textOf(item['id']),
                          child: Text(textOf(item['displayName'])),
                        ),
                      )
                      .toList(),
                  onChanged: publishing || loading ? null : selectCategory,
                  validator: (value) => value == null
                      ? app.t(
                          'Selecione uma categoria disponível.',
                          'Choose an available category.',
                        )
                      : null,
                ),
                const SizedBox(height: 14),
                if (categoryDetailsFuture != null)
                  FutureBuilder<Map<String, dynamic>>(
                    future: categoryDetailsFuture,
                    builder: (context, snapshot) {
                      // A FutureBuilder may retain the last category's data while
                      // waiting on a new future. Never render that stale schema.
                      if (snapshot.connectionState != ConnectionState.done) {
                        return const LinearProgressIndicator();
                      }
                      if (snapshot.hasError || !snapshot.hasData) {
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              app.t(
                                'Não foi possível carregar os detalhes da categoria.',
                                'Could not load category details.',
                              ),
                            ),
                            TextButton(
                              onPressed: publishing || category == null
                                  ? null
                                  : () {
                                      setState(() {
                                        categoryDetails = {};
                                        categoryDetailsFuture = app.repository
                                            .categoryDetails(category!);
                                      });
                                    },
                              child: Text(
                                app.t('Tentar novamente', 'Try again'),
                              ),
                            ),
                          ],
                        );
                      }
                      if (categoryDetails != snapshot.data) {
                        // Synchronize data outside build to avoid setState in build.
                        WidgetsBinding.instance.addPostFrameCallback((_) {
                          if (mounted &&
                              categoryDetailsFuture != null &&
                              category == textOf(snapshot.data!['id'])) {
                            setState(() => categoryDetails = snapshot.data!);
                          }
                        });
                      }
                      return DynamicCategoryFields(
                        key: ValueKey('fields-$category'),
                        categoryId: category!,
                        fields: listOfObjects(snapshot.data!['fields']),
                        repository: app.repository,
                        initial: attributes,
                        onChanged: (changes) => attributes = changes,
                      );
                    },
                  ),
                const SizedBox(height: 14),
                if (conditionEnabled) ...[
                  if (conditionOptions.isNotEmpty)
                    DropdownButtonFormField<String>(
                      key: ValueKey('condition-$category'),
                      initialValue: conditionOptions.contains(condition)
                          ? condition
                          : null,
                      isExpanded: true,
                      decoration: InputDecoration(
                        labelText: app.t('Estado do produto', 'Item condition'),
                      ),
                      items: conditionOptions
                          .map(
                            (value) => DropdownMenuItem(
                              value: value,
                              child: Text(value),
                            ),
                          )
                          .toList(),
                      onChanged: (value) =>
                          setState(() => condition = value ?? ''),
                      validator: (value) =>
                          (conditionRequired || condition.isNotEmpty) &&
                              (value == null || value.isEmpty)
                          ? app.t(
                              'Selecione o estado do produto.',
                              'Choose an item condition.',
                            )
                          : null,
                    )
                  else
                    TextFormField(
                      key: ValueKey('condition-$category'),
                      decoration: InputDecoration(
                        labelText: app.t('Estado do produto', 'Item condition'),
                      ),
                      onChanged: (value) => condition = value,
                      validator: (value) =>
                          conditionRequired &&
                              (value == null || value.trim().isEmpty)
                          ? app.t(
                              'Informe o estado do produto.',
                              'Enter an item condition.',
                            )
                          : null,
                    ),
                  const SizedBox(height: 14),
                ],
                TextFormField(
                  controller: description,
                  maxLines: 5,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: InputDecoration(
                    labelText: app.t('Descrição', 'Description'),
                  ),
                  validator: (v) => (v ?? '').trim().length < 10
                      ? 'Describe the item accurately.'
                      : null,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: price,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: InputDecoration(
                    labelText:
                        '${app.t('Preço', 'Price')} (${currencyFor(locationCountry)})',
                  ),
                  validator: (v) {
                    final value = (v ?? '').trim();
                    final optional =
                        objectOf(categoryDetails['pricing'])['mode'] ==
                        'optional';
                    if (optional && value.isEmpty) return null;
                    final amount = double.tryParse(value.replaceAll(',', '.'));
                    return amount == null || amount <= 0
                        ? 'Enter a valid price.'
                        : null;
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(app.t('Aceito propostas', 'Price negotiable')),
                  value: negotiable,
                  onChanged: (value) => setState(() => negotiable = value),
                ),
                const SizedBox(height: 18),
                SectionHeading(app.t('Localização', 'Location')),
                if (locationCountry != 'BR')
                  OutlinedButton.icon(
                    icon: const Icon(Icons.place_outlined),
                    label: Text(
                      verifiedLocation.isEmpty
                          ? app.t(
                              'Escolher cidade ou bairro',
                              'Choose city or neighborhood',
                            )
                          : '${city.text} · ${state.text}',
                    ),
                    onPressed: () async {
                      final place = await Navigator.push<Map<String, dynamic>>(
                        context,
                        MaterialPageRoute(
                          builder: (_) => LocationPickerScreen(
                            countryCode: locationCountry,
                          ),
                        ),
                      );
                      if (place == null || !mounted) return;
                      setState(() {
                        verifiedLocation = place;
                        city.text = textOf(place['city']);
                        state.text = textOf(
                          place['state'],
                          textOf(place['stateCode']),
                        );
                        district.text = textOf(place['district']);
                      });
                    },
                  ),
                TextFormField(
                  controller: city,
                  readOnly: locationCountry != 'BR',
                  decoration: InputDecoration(
                    labelText: app.t('Cidade', 'City'),
                  ),
                  validator: (v) =>
                      (v ?? '').trim().length < 2 ? 'Enter city.' : null,
                ),
                const SizedBox(height: 14),
                if (locationCountry != 'BR')
                  TextFormField(
                    controller: state,
                    readOnly: true,
                    decoration: const InputDecoration(
                      labelText: 'Região / Region',
                    ),
                  )
                else
                  FutureBuilder<List<Map<String, dynamic>>>(
                    future: statesFuture,
                    builder: (context, snapshot) {
                      if (snapshot.hasError) {
                        return TextFormField(
                          controller: state,
                          decoration: const InputDecoration(
                            labelText: 'Estado (UF)',
                          ),
                          maxLength: 2,
                          validator: (value) => (value ?? '').trim().length != 2
                              ? 'Use a valid state code'
                              : null,
                        );
                      }
                      final states = snapshot.data ?? [];
                      if (states.isEmpty)
                        return const LinearProgressIndicator();
                      return DropdownButtonFormField<String>(
                        initialValue:
                            states.any((e) => textOf(e['code']) == state.text)
                            ? state.text
                            : null,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Estado (UF)',
                        ),
                        items: states
                            .map(
                              (row) => DropdownMenuItem(
                                value: textOf(row['code']),
                                child: Text(
                                  '${textOf(row['name'])} (${textOf(row['code'])})',
                                ),
                              ),
                            )
                            .toList(),
                        onChanged: (value) {
                          if (value == null || value == state.text) return;
                          setState(() {
                            state.text = value;
                            city.clear();
                            citiesFuture = app.repository.brazilCities(
                              value,
                              countryCode: locationCountry,
                            );
                          });
                        },
                        validator: (value) =>
                            value == null ? 'Select a Brazilian state.' : null,
                      );
                    },
                  ),
                const SizedBox(height: 8),
                FutureBuilder<List<String>>(
                  future: citiesFuture,
                  builder: (context, snapshot) {
                    final rows = snapshot.data ?? const <String>[];
                    if (rows.isEmpty) return const SizedBox.shrink();
                    return Wrap(
                      spacing: 5,
                      runSpacing: 0,
                      children: [
                        for (final name in rows.take(5))
                          ActionChip(
                            label: Text(name),
                            onPressed: () => setState(() => city.text = name),
                          ),
                      ],
                    );
                  },
                ),
                TextFormField(
                  controller: district,
                  decoration: InputDecoration(
                    labelText: app.t(
                      'Bairro (opcional)',
                      'Neighborhood (optional)',
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                SectionHeading(
                  app.t('Fotos reais do produto', 'Actual product photos'),
                ),
                Text(
                  app.t(
                    'Escolha de $minimum a $limit fotos para publicar.',
                    'Choose $minimum to $limit photos to publish.',
                  ),
                  style: const TextStyle(fontSize: 12, color: Colors.blueGrey),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: publishing ? null : selectPhotos,
                  icon: const Icon(Icons.add_photo_alternate_outlined),
                  label: Text(app.t('Escolher fotos', 'Choose photos')),
                ),
                if (photos.isEmpty && existingImages.isNotEmpty)
                  SizedBox(
                    height: 82,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: existingImages
                          .map(
                            (url) =>
                                SizedBox(width: 85, child: ListingPhoto(url)),
                          )
                          .toList(),
                    ),
                  ),
                if (photos.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 82,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: photos.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 7),
                      itemBuilder: (context, index) => Semantics(
                        label: 'Photo ${index + 1}',
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(9),
                          child: FutureBuilder(
                            future: photos[index].readAsBytes(),
                            builder: (context, snapshot) => snapshot.hasData
                                ? Image.memory(
                                    snapshot.data!,
                                    width: 85,
                                    height: 82,
                                    fit: BoxFit.cover,
                                  )
                                : const SizedBox(
                                    width: 85,
                                    child: CircularProgressIndicator.adaptive(),
                                  ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: publishing
                      ? null
                      : () async {
                          final selected = await ImagePicker().pickVideo(
                            source: ImageSource.gallery,
                          );
                          if (selected != null && mounted) {
                            setState(() {
                              video = selected;
                              removeVideo = false;
                            });
                          }
                        },
                  icon: const Icon(Icons.videocam_outlined),
                  label: Text(app.t('Adicionar vídeo', 'Add video')),
                ),
                if (video != null) Text(video!.name),
                if (video == null && existingVideo.isNotEmpty && !removeVideo)
                  Text(
                    app.t(
                      'Este anúncio já tem um vídeo.',
                      'This listing already has a video.',
                    ),
                  ),
                if (video != null || (existingVideo.isNotEmpty && !removeVideo))
                  TextButton(
                    onPressed: publishing
                        ? null
                        : () => setState(() {
                            video = null;
                            removeVideo = true;
                          }),
                    child: Text(app.t('Remover vídeo', 'Remove video')),
                  ),
                const SizedBox(height: 23),
                FilledButton.icon(
                  onPressed: publishing || loading || loadError != null
                      ? null
                      : publish,
                  icon: publishing
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.publish_rounded),
                  label: Text(
                    widget.listingId == null
                        ? app.t('Publicar anúncio', 'Publish listing')
                        : app.t('Salvar alterações', 'Save changes'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
