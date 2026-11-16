import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class SavedSearchesScreen extends StatefulWidget {
  const SavedSearchesScreen({super.key});
  @override
  State<SavedSearchesScreen> createState() => _SavedSearchesScreenState();
}

class _SavedSearchesScreenState extends State<SavedSearchesScreen> {
  Future<List<Map<String, dynamic>>>? future;
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.savedSearches();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Buscas salvas', 'Saved searches'))),
      body: AsyncPanel<List<Map<String, dynamic>>>(
        future: future!,
        builder: (context, searches) => ListView(
          children: [
            if (searches.isEmpty)
              ListTile(
                title: Text(
                  app.t(
                    'Salve uma busca na tela Buscar',
                    'Save a search from the Search screen',
                  ),
                ),
              ),
            for (final search in searches)
              Card(
                child: Column(
                  children: [
                    ListTile(
                      title: Text(textOf(search['name'])),
                      trailing: const Icon(Icons.search),
                      onTap: () async {
                        final criteria = objectOf(search['criteria']);
                        final country = textOf(
                          criteria['countryCode'],
                          textOf(criteria['country_code'], app.countryCode),
                        );
                        final href = Uri(
                          path: '/search',
                          queryParameters: {
                            for (final key in [
                              'q',
                              'category',
                              'state',
                              'city',
                              'sort',
                              'latitude',
                              'longitude',
                              'radiusKm',
                            ])
                              if (criteria[key] != null)
                                key: textOf(criteria[key]),
                          },
                        ).toString();
                        try {
                          if (country != app.countryCode) {
                            await app.selectMarket(
                              country,
                              initialLocation: href,
                            );
                            return;
                          }
                          if (context.mounted) context.go(href);
                        } catch (e) {
                          if (context.mounted) showError(context, e);
                        }
                      },
                    ),
                    SwitchListTile(
                      title: Text(app.t('Alertas por e-mail', 'Email alerts')),
                      value: search['alertsEnabled'] == true,
                      onChanged: busy
                          ? null
                          : (enabled) async {
                              setState(() => busy = true);
                              try {
                                await app.repository.searchAlerts(
                                  textOf(search['id']),
                                  enabled,
                                );
                                if (mounted)
                                  setState(
                                    () =>
                                        future = app.repository.savedSearches(),
                                  );
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              } finally {
                                if (mounted) setState(() => busy = false);
                              }
                            },
                    ),
                    TextButton(
                      onPressed: busy
                          ? null
                          : () async {
                              final yes = await showDialog<bool>(
                                context: context,
                                builder: (c) => AlertDialog(
                                  title: Text(
                                    app.t('Excluir busca?', 'Delete search?'),
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () => Navigator.pop(c, false),
                                      child: Text(app.t('Cancelar', 'Cancel')),
                                    ),
                                    FilledButton(
                                      onPressed: () => Navigator.pop(c, true),
                                      child: Text(app.t('Excluir', 'Delete')),
                                    ),
                                  ],
                                ),
                              );
                              if (yes != true || !mounted) return;
                              setState(() => busy = true);
                              try {
                                await app.repository.deleteSearch(
                                  textOf(search['id']),
                                );
                                if (mounted)
                                  setState(
                                    () =>
                                        future = app.repository.savedSearches(),
                                  );
                              } catch (e) {
                                if (context.mounted) showError(context, e);
                              } finally {
                                if (mounted) setState(() => busy = false);
                              }
                            },
                      child: Text(app.t('Excluir', 'Delete')),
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
