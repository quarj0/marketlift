import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'category_attributes.dart';

class SellerDashboardScreen extends StatefulWidget {
  const SellerDashboardScreen({super.key});
  @override
  State<SellerDashboardScreen> createState() => _SellerDashboardScreenState();
}

class _SellerDashboardScreenState extends State<SellerDashboardScreen> {
  Future<List<MarketListing>>? future;
  String? _loadedForAccount;
  bool activating = false;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = null;
    }
    if (!app.signedIn) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          PageHeader(app.t('Vender', 'Sell')),
          Expanded(
            child: SignInPrompt(
              icon: Icons.storefront_outlined,
              title: app.t(
                'Comece a vender no Marketlift',
                'Start selling on Marketlift',
              ),
              description: app.t(
                'Entre para publicar seu primeiro anúncio.',
                'Sign in to publish your first listing.',
              ),
            ),
          ),
        ],
      );
    }
    if (app.account!.sellerId == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          PageHeader(app.t('Vender', 'Sell')),
          Expanded(
            child: emptyState(
              context,
              Icons.storefront_outlined,
              app.t('Ative sua conta de vendedor', 'Activate your seller account'),
              app.t(
                'Publique fotos reais e informações claras sobre seus produtos.',
                'Post real photos and clear descriptions of your items.',
              ),
              action: SizedBox(
                width: 260,
                child: FilledButton(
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
              ),
            ),
          ),
        ],
      );
    }
    future ??= app.repository.myListings();
    return RefreshIndicator(
      onRefresh: () async {
        setState(() => future = app.repository.myListings());
        await future;
      },
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
        children: [
          PageHeader(
            app.t('Vender', 'Sell'),
            subtitle: app.t('Gerencie seus anúncios', 'Manage your listings'),
          ),
          FilledButton.icon(
            style: FilledButton.styleFrom(
              backgroundColor: accent,
              foregroundColor: deepNavy,
            ),
            onPressed: () => context.push('/sell/create'),
            icon: const Icon(Icons.add_rounded),
            label: Text(app.t('Publicar anúncio', 'Post a listing')),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _QuickAction(
                  icon: Icons.receipt_long_outlined,
                  label: app.t('Pedidos', 'Orders'),
                  onTap: () => context.push('/seller-orders'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _QuickAction(
                  icon: Icons.verified_user_outlined,
                  label: app.t('Verificação', 'Verification'),
                  onTap: () => context.push('/seller-verification'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 26),
          AsyncPanel<List<MarketListing>>(
            future: future!,
            builder: (context, listings) {
              if (listings.isEmpty) {
                return emptyState(
                  context,
                  Icons.inventory_2_outlined,
                  app.t('Nenhum anúncio ainda', 'No listings yet'),
                  app.t(
                    'Publique seu primeiro anúncio.',
                    'Publish your first listing.',
                  ),
                );
              }
              int count(String status) =>
                  listings.where((e) => e.status == status).length;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      _Stat(app.t('Ativos', 'Live'), count('published')),
                      const SizedBox(width: 10),
                      _Stat(app.t('Pausados', 'Paused'),
                          count('paused') + count('draft')),
                      const SizedBox(width: 10),
                      _Stat(app.t('Vendidos', 'Sold'), count('sold')),
                    ],
                  ),
                  const SizedBox(height: 26),
                  SectionHeading(app.t('Meus anúncios', 'My listings')),
                  for (final item in listings) ...[
                    _ListingRow(item: item, onChange: change),
                    const SizedBox(height: 10),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }

  Future<void> change(MarketListing item, String action) async {
    try {
      final repo = context.read<MarketliftState>().repository;
      await repo.listingStatus(item.id, action);
      if (mounted) setState(() => future = repo.myListings());
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.icon,
    required this.label,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Panel(
    onTap: onTap,
    padding: const EdgeInsets.all(14),
    child: Row(
      children: [
        IconBadge(icon, size: 38),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
          ),
        ),
      ],
    ),
  );
}

class _Stat extends StatelessWidget {
  const _Stat(this.label, this.value);
  final String label;
  final int value;
  @override
  Widget build(BuildContext context) => Expanded(
    child: Panel(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$value',
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.6,
            ),
          ),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: context.muted, fontSize: 12.5),
          ),
        ],
      ),
    ),
  );
}

class _ListingRow extends StatelessWidget {
  const _ListingRow({required this.item, required this.onChange});
  final MarketListing item;
  final Future<void> Function(MarketListing, String) onChange;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    Widget action(String label, String key, {bool primary = false}) => Expanded(
      child: primary
          ? FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size(0, 42)),
              onPressed: () => onChange(item, key),
              child: Text(label),
            )
          : OutlinedButton(
              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
              onPressed: () => onChange(item, key),
              child: Text(label),
            ),
    );
    final actions = <Widget>[
      if (item.status == 'draft' || item.status == 'paused')
        action(app.t('Publicar', 'Publish'), 'publish', primary: true),
      if (item.status == 'published') ...[
        action(app.t('Pausar', 'Pause'), 'pause'),
        const SizedBox(width: 8),
        action(app.t('Vendido', 'Sold'), 'sold', primary: true),
      ],
    ];
    return Panel(
      padding: const EdgeInsets.all(12),
      child: Column(
        children: [
          InkWell(
            onTap: () => context.push('/listing/${item.slug}'),
            child: Row(
              children: [
                SizedBox(
                  width: 72,
                  height: 72,
                  child: ListingPhoto(item.image, radius: 14),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14.5,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        item.formattedPrice,
                        style: TextStyle(
                          color: context.brand,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          StatusPill(
                            item.status,
                            tone: toneForStatus(item.status),
                          ),
                          const SizedBox(width: 8),
                          Icon(Icons.visibility_outlined,
                              size: 14, color: context.muted),
                          const SizedBox(width: 3),
                          Text(
                            '${item.views}',
                            style: TextStyle(color: context.muted, fontSize: 12),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (actions.isNotEmpty) ...[
            const SizedBox(height: 12),
            Row(children: actions),
          ],
        ],
      ),
    );
  }
}

class CreateListingScreen extends StatefulWidget {
  const CreateListingScreen({super.key});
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
  List<XFile> photos = [];
  List<Map<String, dynamic>> categories = [];
  String? category;
  String condition = '';
  bool negotiable = false;
  bool loading = false;
  bool publishing = false;

  int get photoLimit => category == 'vehicles'
      ? 10
      : category == 'properties'
      ? 7
      : 6;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!categoriesRequested) {
      categoriesRequested = true;
      final repo = context.read<MarketliftState>().repository;
      statesFuture = repo.brazilStates();
      citiesFuture = repo.brazilCities(state.text);
      loadCategories();
    }
  }

  Future<void> loadCategories() async {
    setState(() => loading = true);
    try {
      final result = await context
          .read<MarketliftState>()
          .repository
          .categories();
      if (mounted) {
        setState(() {
          categories = result.where((item) => item['active'] != false).toList();
        });
        if (categories.isNotEmpty && category == null) {
          selectCategory(textOf(categories.first['id']));
        }
      }
    } catch (error) {
      if (mounted) showError(context, error);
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
      if (photos.length > photoLimit) photos = [];
    });
  }

  List<Map<String, dynamic>> allCategories() {
    final values = <Map<String, dynamic>>[];
    void visit(List<Map<String, dynamic>> nodes, int depth) {
      for (final node in nodes) {
        if (node['active'] == false) continue;
        values.add({
          ...node,
          'displayName': '${List.filled(depth, '  ').join()}${textOf(node['name'])}',
        });
        visit(listOfObjects(node['subcategories']), depth + 1);
      }
    }

    visit(categories, 0);
    return values;
  }

  Future<void> selectPhotos() async {
    try {
      final selected = await ImagePicker().pickMultiImage(
        imageQuality: 84,
        maxWidth: 1800,
      );
      if (!mounted || selected.isEmpty) return;
      final merged = [...photos, ...selected];
      if (merged.length > photoLimit) {
        showError(context, 'Maximum $photoLimit photos for this category.');
        return;
      }
      setState(() => photos = merged);
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  Future<void> publish() async {
    if (!form.currentState!.validate() || publishing) return;
    if (category == null || photos.length < 3) {
      showError(context, 'Select a category and at least three real photos.');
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
    setState(() => publishing = true);
    try {
      final item = await context.read<MarketliftState>().repository.publish(
        title: title.text,
        description: description.text,
        price: amount ?? 0,
        priceOptional: optionalPrice,
        category: category!,
        city: city.text,
        state: state.text,
        district: district.text,
        attributes: attributes,
        photos: photos,
        negotiable: negotiable,
        condition: condition,
      );
      if (!mounted) return;
      showNotice(context, 'Listing submitted successfully.');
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

  Widget _section(String heading, List<Widget> children) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Panel(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            heading,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.2,
            ),
          ),
          const SizedBox(height: 14),
          ...children,
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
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
      appBar: AppBar(title: Text(app.t('Novo anúncio', 'New listing'))),
      body: Form(
        key: form,
        child: Column(
          children: [
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 620),
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                    children: [
                      _section(app.t('O que você vai vender?', 'What are you selling?'), [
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
                        if (loading) const LinearProgressIndicator(),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          initialValue: category,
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
                          onChanged: selectCategory,
                        ),
                      ]),
                      if (categoryDetailsFuture != null)
                        FutureBuilder<Map<String, dynamic>>(
                          future: categoryDetailsFuture,
                          builder: (context, snapshot) {
                            if (snapshot.hasError) {
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 16),
                                child: Text(
                                  'Could not load category details: ${snapshot.error}',
                                  style: TextStyle(color: context.colors.error),
                                ),
                              );
                            }
                            if (!snapshot.hasData) {
                              return const Padding(
                                padding: EdgeInsets.only(bottom: 16),
                                child: LinearProgressIndicator(),
                              );
                            }
                            if (categoryDetails != snapshot.data) {
                              WidgetsBinding.instance.addPostFrameCallback((_) {
                                if (mounted &&
                                    categoryDetailsFuture != null &&
                                    category == textOf(snapshot.data!['id'])) {
                                  setState(() => categoryDetails = snapshot.data!);
                                }
                              });
                            }
                            return _section(app.t('Detalhes', 'Details'), [
                              DynamicCategoryFields(
                                key: ValueKey('fields-$category'),
                                categoryId: category!,
                                fields: listOfObjects(snapshot.data!['fields']),
                                repository: app.repository,
                                onChanged: (changes) => attributes = changes,
                              ),
                              if (conditionEnabled) ...[
                                const SizedBox(height: 14),
                                if (conditionOptions.isNotEmpty)
                                  DropdownButtonFormField<String>(
                                    key: ValueKey('condition-$category'),
                                    initialValue: condition.isEmpty ? null : condition,
                                    isExpanded: true,
                                    decoration: InputDecoration(
                                      labelText: app.t('Estado do produto', 'Item condition'),
                                    ),
                                    items: conditionOptions
                                        .map((value) => DropdownMenuItem(
                                              value: value,
                                              child: Text(value),
                                            ))
                                        .toList(),
                                    onChanged: (value) =>
                                        setState(() => condition = value ?? ''),
                                    validator: (value) =>
                                        conditionRequired &&
                                            (value == null || value.isEmpty)
                                        ? app.t('Selecione o estado do produto.',
                                            'Choose an item condition.')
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
                                        ? app.t('Informe o estado do produto.',
                                            'Enter an item condition.')
                                        : null,
                                  ),
                              ],
                            ]);
                          },
                        ),
                      _section(app.t('Descrição e preço', 'Description & price'), [
                        TextFormField(
                          controller: description,
                          maxLines: 5,
                          textCapitalization: TextCapitalization.sentences,
                          decoration: InputDecoration(
                            labelText: app.t('Descrição', 'Description'),
                            alignLabelWithHint: true,
                          ),
                          validator: (v) => (v ?? '').trim().length < 10
                              ? 'Describe the item accurately.'
                              : null,
                        ),
                        const FieldGap(),
                        TextFormField(
                          controller: price,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Preço (R\$)',
                            prefixIcon: Icon(Icons.payments_outlined),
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
                      ]),
                      _section(app.t('Localização', 'Location'), [
                        FutureBuilder<List<Map<String, dynamic>>>(
                          future: statesFuture,
                          builder: (context, snapshot) {
                            if (snapshot.hasError) {
                              return TextFormField(
                                controller: state,
                                decoration: const InputDecoration(labelText: 'Estado (UF)'),
                                maxLength: 2,
                                validator: (value) => (value ?? '').trim().length != 2
                                    ? 'Use a valid state code'
                                    : null,
                              );
                            }
                            final states = snapshot.data ?? [];
                            if (states.isEmpty) return const LinearProgressIndicator();
                            return DropdownButtonFormField<String>(
                              initialValue: states.any((e) => textOf(e['code']) == state.text)
                                  ? state.text
                                  : null,
                              isExpanded: true,
                              decoration: const InputDecoration(labelText: 'Estado (UF)'),
                              items: states
                                  .map((row) => DropdownMenuItem(
                                        value: textOf(row['code']),
                                        child: Text('${textOf(row['name'])} (${textOf(row['code'])})'),
                                      ))
                                  .toList(),
                              onChanged: (value) {
                                if (value == null || value == state.text) return;
                                setState(() {
                                  state.text = value;
                                  city.clear();
                                  citiesFuture = app.repository.brazilCities(value);
                                });
                              },
                              validator: (value) =>
                                  value == null ? 'Select a Brazilian state.' : null,
                            );
                          },
                        ),
                        const FieldGap(),
                        TextFormField(
                          controller: city,
                          decoration: InputDecoration(labelText: app.t('Cidade', 'City')),
                          validator: (v) =>
                              (v ?? '').trim().length < 2 ? 'Enter city.' : null,
                        ),
                        FutureBuilder<List<String>>(
                          future: citiesFuture,
                          builder: (context, snapshot) {
                            final rows = snapshot.data ?? const <String>[];
                            if (rows.isEmpty) return const SizedBox.shrink();
                            return Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Wrap(
                                spacing: 6,
                                children: [
                                  for (final name in rows.take(5))
                                    ActionChip(
                                      label: Text(name),
                                      onPressed: () => setState(() => city.text = name),
                                    ),
                                ],
                              ),
                            );
                          },
                        ),
                        const FieldGap(),
                        TextFormField(
                          controller: district,
                          decoration: InputDecoration(
                            labelText: app.t('Bairro (opcional)', 'Neighborhood (optional)'),
                          ),
                        ),
                      ]),
                      _section(app.t('Fotos reais do produto', 'Actual product photos'), [
                        Text(
                          app.t(
                            'Adicione de 3 a $photoLimit fotos para publicar.',
                            'Add 3 to $photoLimit photos to publish.',
                          ),
                          style: TextStyle(color: context.muted, fontSize: 13),
                        ),
                        const SizedBox(height: 12),
                        GridView.count(
                          crossAxisCount: 3,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 8,
                          crossAxisSpacing: 8,
                          children: [
                            for (final (index, file) in photos.indexed)
                              _PhotoTile(
                                file: file,
                                cover: index == 0,
                                onRemove: () => setState(() => photos.removeAt(index)),
                              ),
                            if (photos.length < photoLimit)
                              InkWell(
                                onTap: publishing ? null : selectPhotos,
                                borderRadius: BorderRadius.circular(14),
                                child: Container(
                                  decoration: BoxDecoration(
                                    color: context.tint,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: context.brand.withValues(alpha: 0.5)),
                                  ),
                                  child: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      Icon(Icons.add_photo_alternate_outlined,
                                          color: context.brand),
                                      const SizedBox(height: 4),
                                      Text(
                                        '${photos.length}/$photoLimit',
                                        style: TextStyle(
                                          color: context.brand,
                                          fontWeight: FontWeight.w700,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ]),
                    ],
                  ),
                ),
              ),
            ),
            BottomActionBar(
              child: FilledButton.icon(
                onPressed: publishing ? null : publish,
                icon: publishing
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.publish_rounded),
                label: Text(app.t('Publicar anúncio', 'Publish listing')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PhotoTile extends StatelessWidget {
  const _PhotoTile({
    required this.file,
    required this.cover,
    required this.onRemove,
  });
  final XFile file;
  final bool cover;
  final VoidCallback onRemove;
  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: FutureBuilder(
          future: file.readAsBytes(),
          builder: (context, snapshot) => snapshot.hasData
              ? Image.memory(snapshot.data!, fit: BoxFit.cover)
              : ColoredBox(
                  color: context.raised,
                  child: const Center(child: CircularProgressIndicator.adaptive()),
                ),
        ),
      ),
      if (cover)
        const Positioned(left: 6, bottom: 6, child: StatusPill('Cover', tone: PillTone.brand)),
      Positioned(
        top: 4,
        right: 4,
        child: Material(
          color: Colors.black54,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onRemove,
            child: const Tooltip(
              message: 'Remove photo',
              child: SizedBox(
                width: 28,
                height: 28,
                child: Icon(Icons.close_rounded, size: 16, color: Colors.white),
              ),
            ),
          ),
        ),
      ),
    ],
  );
}
