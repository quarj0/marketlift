import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import 'api.dart';

class Assignment {
  Assignment(Json data)
    : id = data['id'] as String,
      dispatchId = data['id'] as String,
      reference = data['reference']?.toString() ?? '',
      title = data['title']?.toString() ?? '',
      quantity = data['quantity']?.toString() ?? '',
      state = data['state'] as String,
      changed = DateTime.tryParse(data['updated_at']?.toString() ?? ''),
      address = _address(data['shipping_address']),
      pickupAddress =
          {'assigned', 'accepted'}.contains(data['state']) &&
              data['pickup_address'] is String
          ? (data['pickup_address'] as String).trim()
          : '',
      actions = Set<String>.unmodifiable(
        (data['allowed_actions'] as List).whereType<String>(),
      ),
      latestLocation = DateTime.tryParse(
        (data['latest_location'] as Json?)?['recorded_at']?.toString() ?? '',
      );

  static String _address(dynamic value) {
    if (value is! Json) return '';
    return [
      for (final k in [
        'street',
        'number',
        'complement',
        'district',
        'city',
        'state',
        if (value['zipCode'] == null) 'cep' else 'zipCode',
        'country',
      ])
        if (value[k] != null && value[k].toString().trim().isNotEmpty)
          value[k].toString().trim(),
    ].join(', ');
  }

  final String id,
      dispatchId,
      reference,
      title,
      quantity,
      state,
      address,
      pickupAddress;
  final Set<String> actions;
  final DateTime? changed, latestLocation;
}

class PendingCommand {
  PendingCommand(this.id, this.dispatchId, this.action, this.body)
    : key = const Uuid().v4();
  final String id, dispatchId, action, key;
  final Json body;
}

/// Holds sensitive dispatch data in memory only. Commands are single-flight;
/// an uncertain outcome blocks new commands until the original is reconciled.
class CourierController extends ChangeNotifier {
  CourierController(this.api);
  final CourierApi api;
  bool initialized = false, signedIn = false, busy = false, available = false;
  bool online = false, history = false, hasMore = false;
  bool refreshing = false;
  String? error;
  String? accountStatus;
  List<Assignment> items = [];
  PendingCommand? pending;
  int _epoch = 0;
  bool _disposed = false;

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  bool _current(int epoch) => !_disposed && epoch == _epoch;

  void _clear() {
    signedIn = false;
    accountStatus = null;
    online = false;
    available = false;
    items = [];
    pending = null;
    history = false;
    busy = false;
    refreshing = false;
    hasMore = false;
  }

  Future<void> _handle(Object failure, int epoch) async {
    if (!_current(epoch)) return;
    final e = failure is DeliveryError
        ? failure
        : const DeliveryError(0, 'invalid_response');
    if (e.revoked) {
      _epoch++;
      _clear();
      error = 'session';
      await api.forget().catchError((Object _) {});
    } else {
      error = switch (e.code) {
        'pin_invalid' => 'pin_invalid',
        'pin_locked' => 'pin_locked',
        _ => switch (e.status) {
          400 => 'invalid',
          404 => 'missing',
          409 => 'conflict',
          429 => 'limited',
          _ => 'network',
        },
      };
      if (e.uncertain) online = false;
    }
  }

  Future<void> initialize() async {
    if (busy) return;
    busy = true;
    _emit();
    final epoch = _epoch;
    try {
      final rider = await api.me();
      if (!_current(epoch)) return;
      await _activate(rider, epoch);
    } catch (e) {
      await _handle(e, epoch);
    } finally {
      if (_current(epoch)) busy = false;
      initialized = true;
      _emit();
    }
  }

  Future<void> _activate(Json rider, int epoch) async {
    if (rider['active'] != true) {
      _clear();
      final status = rider['onboarding_status'];
      accountStatus = {'not_started', 'pending', 'inactive'}.contains(status)
          ? status as String
          : 'inactive';
      error = null;
      return;
    }
    accountStatus = null;
    signedIn = true;
    available = rider['available'] == true;
    await _fetch(epoch);
  }

  Future<void> login(String identifier, String password) async {
    if (busy) return;
    busy = true;
    error = null;
    _emit();
    final epoch = _epoch;
    try {
      final rider = await api.signIn(identifier, password);
      if (_current(epoch)) await _activate(rider, epoch);
    } catch (e) {
      await _handle(e, epoch);
    } finally {
      if (_current(epoch)) busy = false;
      _emit();
    }
  }

  Future<void> requestOnboarding() async {
    if (busy || accountStatus != 'not_started') return;
    busy = true;
    error = null;
    final epoch = _epoch;
    _emit();
    try {
      final result = await api.onboarding();
      if (_current(epoch)) await _activate(result, epoch);
    } catch (e) {
      await _handle(e, epoch);
    } finally {
      if (_current(epoch)) busy = false;
      _emit();
    }
  }

  Future<void> logout() async {
    if (busy) return;
    _epoch++;
    _clear();
    pending = null;
    busy = true;
    error = null;
    _emit();
    try {
      await api.signOut();
    } catch (_) {
      // A network failure cannot be represented as remote session revocation.
      error = 'signedout_local';
      await api.forget().catchError((Object _) {});
    } finally {
      busy = false;
      _emit();
    }
  }

  Future<void> _fetch(int epoch, {bool append = false}) async {
    final rider = await api.me();
    if (!_current(epoch)) return;
    if (rider['active'] != true) {
      throw const DeliveryError(403, 'not_rider');
    }
    available = rider['available'] == true;
    final base = append ? items.length : 0;
    final page = await api.assignments(history: history, offset: base);
    if (!_current(epoch)) return;
    final rows = (page['results'] as List)
        .map((e) => Assignment(e as Json))
        .toList();
    items = append
        ? [
            ...items,
            ...rows.where((row) => !items.any((old) => old.id == row.id)),
          ]
        : rows;
    hasMore = (page['count'] as int) > base + rows.length;
    online = true;
    error = null;
  }

  Future<void> refresh({bool? showHistory, bool append = false}) async {
    if (busy || !signedIn || refreshing) return;
    if (showHistory != null && history != showHistory) {
      history = showHistory;
      items = [];
      hasMore = false;
      append = false;
    }
    refreshing = true;
    _emit();
    final epoch = _epoch;
    try {
      await _fetch(epoch, append: append);
    } catch (e) {
      await _handle(e, epoch);
    } finally {
      if (_current(epoch)) refreshing = false;
      _emit();
    }
  }

  Future<void> setAvailability(bool value) async {
    if (!signedIn || !online || busy || refreshing || pending != null) return;
    busy = true;
    _emit();
    final epoch = _epoch;
    try {
      final result = await api.availability(value);
      if (_current(epoch)) {
        available = result['available'] == true;
        error = null;
      }
    } catch (e) {
      await _handle(e, epoch);
    } finally {
      if (_current(epoch)) busy = false;
      _emit();
    }
  }

  Future<void> perform(
    Assignment row,
    String action, [
    Json body = const {},
  ]) async {
    if (!signedIn ||
        !online ||
        busy ||
        refreshing ||
        pending != null ||
        history) {
      error = 'conflict';
      _emit();
      return;
    }
    if (!items.any(
      (candidate) =>
          candidate.id == row.id &&
          candidate.dispatchId == row.dispatchId &&
          candidate.state == row.state &&
          candidate.actions.contains(action),
    )) {
      error = 'conflict';
      _emit();
      return;
    }
    pending = PendingCommand(row.id, row.dispatchId, action, {...body});
    await retry();
  }

  Future<void> retry() async {
    final command = pending;
    if (command == null || !signedIn || busy || refreshing) return;
    busy = true;
    _emit();
    final epoch = _epoch;
    var confirmed = false;
    try {
      await api.action(command.id, command.action, command.body, command.key);
      if (!_current(epoch)) return;
      confirmed = true;
      pending =
          null; // Server confirmed the mutation, not merely a local change.
      await _fetch(epoch);
    } catch (e) {
      if (!_current(epoch)) return;
      if (e is DeliveryError && !e.uncertain) {
        pending = null;
        if (e.status == 409 || e.status == 404) {
          try {
            await _fetch(epoch);
          } catch (refreshError) {
            await _handle(refreshError, epoch);
          }
        }
      }
      await _handle(e, epoch);
      if (confirmed && _current(epoch) && signedIn) {
        online = false;
        error = 'confirmed_refresh_failed';
      }
    } finally {
      if (_current(epoch)) busy = false;
      _emit();
    }
  }

  /// Discard a local retry (including any PIN) only after a fresh server read.
  Future<void> reconcile() async {
    if (pending == null || busy || refreshing) return;
    await refresh();
    if (online && error == null) {
      pending = null;
      _emit();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    _clear();
    super.dispose();
  }
}
