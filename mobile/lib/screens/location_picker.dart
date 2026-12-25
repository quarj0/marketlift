import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../models/market_models.dart';

class LocationPickerScreen extends StatefulWidget {
  const LocationPickerScreen({this.countryCode, super.key});
  final String? countryCode;
  @override
  State<LocationPickerScreen> createState() => _LocationPickerScreenState();
}

class _LocationPickerScreenState extends State<LocationPickerScreen> {
  final input = TextEditingController();
  Timer? timer;
  int generation = 0;
  bool busy = false;
  String? error;
  List<Map<String, dynamic>> results = [];
  void search(String value) {
    timer?.cancel();
    final request = ++generation;
    if (value.trim().length < 2) {
      setState(() {
        results = [];
        busy = false;
      });
      return;
    }
    timer = Timer(const Duration(milliseconds: 350), () async {
      setState(() {
        busy = true;
        error = null;
      });
      try {
        final items = await context
            .read<MarketliftState>()
            .repository
            .searchLocations(value, countryCode: widget.countryCode);
        if (mounted && request == generation)
          setState(
            () => results = items
                .where((r) => textOf(r['locationToken']).isNotEmpty)
                .toList(),
          );
      } catch (e) {
        if (mounted && request == generation)
          setState(() => error = e.toString());
      } finally {
        if (mounted && request == generation) setState(() => busy = false);
      }
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Escolher localização', 'Choose location')),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              controller: input,
              autofocus: true,
              onChanged: search,
              decoration: InputDecoration(
                labelText: app.t('Cidade ou bairro', 'City or neighborhood'),
                prefixIcon: const Icon(Icons.search),
              ),
            ),
          ),
          if (busy) const LinearProgressIndicator(),
          if (error != null)
            TextButton(
              onPressed: () => search(input.text),
              child: Text('${app.t('Tentar novamente', 'Retry')}: $error'),
            ),
          Expanded(
            child: ListView(
              children: [
                for (final place in results)
                  ListTile(
                    title: Text(
                      textOf(
                        place['label'],
                        textOf(place['displayName'], textOf(place['city'])),
                      ),
                    ),
                    subtitle: Text(
                      '${textOf(place['district'])} ${textOf(place['state'])}',
                    ),
                    onTap: () => Navigator.pop(context, place),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
