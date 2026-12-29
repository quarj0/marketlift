import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_state.dart';
import '../models/market_models.dart';

/// Customer order-only delivery tracking. No courier credentials or location
/// polling run in the marketplace application.
class DeliveryProgressPanel extends StatefulWidget {
  const DeliveryProgressPanel({
    required this.orderId,
    required this.seller,
    super.key,
  });
  final String orderId;
  final bool seller;

  @override
  State<DeliveryProgressPanel> createState() => _DeliveryProgressPanelState();
}

class _DeliveryProgressPanelState extends State<DeliveryProgressPanel> {
  Map<String, dynamic>? progress;
  bool loading = false;
  bool unavailable = false;
  Timer? expiry;

  Future<void> refresh() async {
    if (loading || widget.orderId.isEmpty) return;
    final app = context.read<MarketliftState>();
    final generation = app.accountGeneration;
    final userId = app.account?.id;
    if (userId == null) return;
    expiry?.cancel();
    setState(() {
      loading = true;
      unavailable = false;
      progress = null;
    });
    try {
      final result = await app.repository.deliveryProgress(widget.orderId);
      if (!mounted ||
          app.accountGeneration != generation ||
          app.account?.id != userId)
        return;
      setState(() => progress = result);
      final raw = objectOf(result['latest_location']);
      final timestamp = DateTime.tryParse(textOf(raw['recorded_at']));
      if (timestamp != null) {
        final remaining = timestamp
            .add(const Duration(minutes: 5))
            .difference(DateTime.now());
        if (remaining > Duration.zero) {
          expiry = Timer(remaining, () {
            if (mounted) setState(() {});
          });
        }
      }
    } catch (_) {
      if (mounted &&
          app.accountGeneration == generation &&
          app.account?.id == userId) {
        setState(() => unavailable = true);
      }
    } finally {
      if (mounted &&
          app.accountGeneration == generation &&
          app.account?.id == userId) {
        setState(() => loading = false);
      }
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) refresh();
    });
  }

  @override
  void dispose() {
    expiry?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final state = textOf(progress?['state']);
    final label = switch (state) {
      'unassigned' => app.t('Aguardando entregador', 'Waiting for courier'),
      'assigned' => app.t('Entregador designado', 'Courier assigned'),
      'accepted' => app.t('Entrega aceita', 'Delivery accepted'),
      'out_for_delivery' => app.t('Saiu para entrega', 'Out for delivery'),
      'exception' => app.t('Problema na entrega', 'Delivery issue'),
      'returned' => app.t('Devolvido', 'Returned'),
      'declined' => app.t('Entrega recusada', 'Delivery declined'),
      'delivered' => app.t('Entregue', 'Delivered'),
      'cancelled' => app.t('Cancelado', 'Cancelled'),
      _ => app.t('Status indisponível', 'Status unavailable'),
    };
    final raw = objectOf(progress?['latest_location']);
    final timestamp = DateTime.tryParse(textOf(raw['recorded_at']));
    final latitude = raw['latitude'];
    final longitude = raw['longitude'];
    final now = DateTime.now();
    final hasLocation =
        !widget.seller &&
        state == 'out_for_delivery' &&
        timestamp != null &&
        !timestamp.isAfter(now) &&
        now.difference(timestamp) < const Duration(minutes: 5) &&
        latitude is num &&
        latitude.isFinite &&
        latitude.abs() <= 90 &&
        longitude is num &&
        longitude.isFinite &&
        longitude.abs() <= 180;

    final localizations = MaterialLocalizations.of(context);
    final checkedAt = timestamp == null
        ? ''
        : '${localizations.formatMediumDate(timestamp.toLocal())} ${localizations.formatTimeOfDay(TimeOfDay.fromDateTime(timestamp.toLocal()))}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextButton.icon(
          onPressed: loading ? null : refresh,
          icon: const Icon(Icons.local_shipping_outlined),
          label: Text(
            loading
                ? app.t('Consultando entrega…', 'Checking delivery…')
                : app.t('Acompanhar entrega', 'Track delivery'),
          ),
        ),
        if (unavailable)
          Text(
            app.t(
              'Rastreamento indisponível. Tente novamente mais tarde.',
              'Delivery tracking is unavailable. Try again later.',
            ),
          ),
        if (progress != null) Text(label),
        if (hasLocation) ...[
          Text(
            app.t(
              'Localização atualizada: $checkedAt',
              'Location updated: $checkedAt',
            ),
          ),
          TextButton(
            onPressed: () async {
              // Recheck expiry on the actual gesture, including after app resume.
              if (DateTime.now().difference(timestamp) >=
                      const Duration(minutes: 5) ||
                  !app.signedIn) {
                if (mounted) setState(() {});
                return;
              }
              // Sharing with a map provider is an explicit customer action.
              final url = Uri.https('www.google.com', '/maps/search/', {
                'api': '1',
                'query': '$latitude,$longitude',
              });
              try {
                if (!await launchUrl(
                  url,
                  mode: LaunchMode.externalApplication,
                )) {
                  throw StateError('Map unavailable');
                }
              } catch (_) {
                if (context.mounted)
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        app.t('Mapa indisponível.', 'Map is unavailable.'),
                      ),
                    ),
                  );
              }
            },
            child: Text(app.t('Ver no mapa', 'View on map')),
          ),
        ],
      ],
    );
  }
}
