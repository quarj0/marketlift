import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class MarketsScreen extends StatefulWidget {
  const MarketsScreen({super.key});
  @override
  State<MarketsScreen> createState() => _MarketsScreenState();
}

class _MarketsScreenState extends State<MarketsScreen> {
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Escolha o país', 'Choose country'))),
      body: ListView(
        children: [
          if (app.markets.isEmpty)
            ListTile(
              title: Text(
                app.t(
                  'Não foi possível carregar os países',
                  'Could not load countries',
                ),
              ),
              trailing: IconButton(
                icon: const Icon(Icons.refresh),
                onPressed: busy
                    ? null
                    : () async {
                        setState(() => busy = true);
                        try {
                          final data = await app.repository.capabilities();
                          if (mounted)
                            setState(
                              () => app.markets = listOfObjects(
                                data['enabledMarkets'],
                              ),
                            );
                        } catch (e) {
                          if (context.mounted) showError(context, e);
                        } finally {
                          if (mounted) setState(() => busy = false);
                        }
                      },
              ),
            ),
          for (final market in app.markets)
            ListTile(
              title: Text(textOf(market['countryName'])),
              subtitle: Text(textOf(market['currency'])),
              selected: market['countryCode'] == app.countryCode,
              leading: const Icon(Icons.public),
              onTap: busy
                  ? null
                  : () async {
                      final code = textOf(market['countryCode']);
                      if (code == app.countryCode) {
                        // Selecting the current market does not recreate the app.
                        context.go('/');
                        return;
                      }
                      setState(() => busy = true);
                      try {
                        await app.selectMarket(code);
                      } catch (e) {
                        if (context.mounted) {
                          setState(() => busy = false);
                          showError(context, e);
                        }
                      }
                    },
            ),
        ],
      ),
    );
  }
}
