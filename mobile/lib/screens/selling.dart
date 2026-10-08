import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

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
    return RefreshIndicator(
      onRefresh: () async {
        setState(() => future = app.repository.myListings());
        await future;
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SectionHeading(app.t('Meus anúncios', 'My listings')),
          FilledButton.icon(
            onPressed: () => context.push('/sell/create'),
            icon: const Icon(Icons.add),
            label: Text(app.t('Publicar anúncio', 'Post a listing')),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () => context.push('/seller-orders'),
            icon: const Icon(Icons.receipt_long_outlined),
            label: Text(app.t('Pedidos dos compradores', 'Buyer orders')),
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
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.end,
                                    children: [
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
      final repo = context.read<MarketliftState>().repository;
      await repo.listingStatus(item.id, action);
      if (mounted) setState(() => future = repo.myListings());
    } catch (error) {
      if (mounted) showError(context, error);
    }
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
  List<XFile> photos = [];
  List<Map<String, dynamic>> categories = [];
  String? category;
  String condition = '';
  bool negotiable = false;
  bool loading = false;
  bool publishing = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!loading && categories.isEmpty) loadCategories();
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
          if (categories.isNotEmpty) {
            category ??= textOf(categories.first['id']);
          }
        });
      }
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> selectPhotos() async {
    try {
      final selected = await ImagePicker().pickMultiImage(
        imageQuality: 84,
        maxWidth: 1800,
      );
      if (!mounted || selected.isEmpty) return;
      final limit = category == 'vehicles'
          ? 10
          : category == 'properties'
          ? 7
          : 6;
      if (selected.length > limit) {
        showError(context, 'Maximum $limit photos for this category.');
        return;
      }
      setState(() => photos = selected);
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
    final amount = double.tryParse(price.text.replaceAll(',', '.'));
    if (amount == null || amount <= 0) {
      showError(context, 'Enter a valid price.');
      return;
    }
    setState(() => publishing = true);
    try {
      final item = await context.read<MarketliftState>().repository.publish(
        title: title.text,
        description: description.text,
        price: amount,
        category: category!,
        city: city.text,
        state: state.text,
        photos: photos,
        negotiable: negotiable,
        condition: condition,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Listing submitted successfully.')),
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
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final limit = category == 'vehicles'
        ? 10
        : category == 'properties'
        ? 7
        : 6;
    final selected = categories.where((item) => textOf(item['id']) == category);
    final rules = selected.isEmpty
        ? <String, dynamic>{}
        : objectOf(selected.first['condition']);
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
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 620),
          child: Form(
            key: form,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 38),
              children: [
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
                  initialValue: category,
                  isExpanded: true,
                  decoration: InputDecoration(
                    labelText: app.t('Categoria', 'Category'),
                  ),
                  items: categories
                      .map(
                        (item) => DropdownMenuItem(
                          value: textOf(item['id']),
                          child: Text(textOf(item['name'])),
                        ),
                      )
                      .toList(),
                  onChanged: (value) => setState(() {
                    category = value;
                    condition = '';
                    if (photos.length >
                        (value == 'vehicles'
                            ? 10
                            : value == 'properties'
                            ? 7
                            : 6)) {
                      photos = [];
                    }
                  }),
                ),
                const SizedBox(height: 14),
                if (conditionEnabled) ...[
                  if (conditionOptions.isNotEmpty)
                    DropdownButtonFormField<String>(
                      key: ValueKey('condition-$category'),
                      initialValue: condition.isEmpty ? null : condition,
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
                          conditionRequired && (value == null || value.isEmpty)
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
                  decoration: const InputDecoration(labelText: 'Preço (R\$)'),
                  validator: (v) =>
                      double.tryParse((v ?? '').replaceAll(',', '.')) == null
                      ? 'Enter a price.'
                      : null,
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(app.t('Aceito propostas', 'Price negotiable')),
                  value: negotiable,
                  onChanged: (value) => setState(() => negotiable = value),
                ),
                const SizedBox(height: 18),
                SectionHeading(app.t('Localização', 'Location')),
                TextFormField(
                  controller: city,
                  decoration: InputDecoration(
                    labelText: app.t('Cidade', 'City'),
                  ),
                  validator: (v) =>
                      (v ?? '').trim().length < 2 ? 'Enter city.' : null,
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: state,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(labelText: 'Estado (UF)'),
                  maxLength: 2,
                  validator: (v) =>
                      (v ?? '').trim().length != 2 ? 'Use a state code.' : null,
                ),
                const SizedBox(height: 12),
                SectionHeading(
                  app.t('Fotos reais do produto', 'Actual product photos'),
                ),
                Text(
                  app.t(
                    'Escolha de 3 a $limit fotos para publicar.',
                    'Choose 3 to $limit photos to publish.',
                  ),
                  style: const TextStyle(fontSize: 12, color: Colors.blueGrey),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: publishing ? null : selectPhotos,
                  icon: const Icon(Icons.add_photo_alternate_outlined),
                  label: Text(app.t('Escolher fotos', 'Choose photos')),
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
                const SizedBox(height: 23),
                FilledButton.icon(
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
              ],
            ),
          ),
        ),
      ),
    );
  }
}
