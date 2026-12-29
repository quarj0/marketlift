import 'package:flutter/material.dart';

import '../models/market_models.dart';
import '../data/marketlift_repository.dart';

/// Renders only the fields defined by the currently selected server category.
/// These values are passed as ListingInput.attributes, never fabricated keys.
class DynamicCategoryFields extends StatefulWidget {
  const DynamicCategoryFields({
    required this.categoryId,
    required this.fields,
    required this.repository,
    required this.onChanged,
    this.initial = const {},
    super.key,
  });

  final String categoryId;
  final Map<String, dynamic> initial;
  final List<Map<String, dynamic>> fields;
  final MarketliftRepository repository;
  final ValueChanged<Map<String, dynamic>> onChanged;

  @override
  State<DynamicCategoryFields> createState() => _DynamicCategoryFieldsState();
}

class _DynamicCategoryFieldsState extends State<DynamicCategoryFields> {
  late final Map<String, dynamic> _values = Map.of(widget.initial);
  final Map<String, TextEditingController> _customControllers = {};
  final Map<String, Future<List<Map<String, dynamic>>>> _loadingOptions = {};

  @override
  void dispose() {
    for (final controller in _customControllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  void _set(String id, dynamic value) {
    setState(() {
      if (value == null || value is String && value.trim().isEmpty) {
        _values.remove(id);
      } else {
        _values[id] = value;
      }
      // Dependent selections belong to the previous parent option.
      void clearDependents(String parent) {
        for (final field in widget.fields) {
          if (textOf(field['dependsOn']) == parent) {
            final childId = textOf(field['id']);
            _values.remove(childId);
            _customControllers[childId]?.clear();
            clearDependents(childId);
          }
        }
      }

      clearDependents(id);
      if (widget.fields.any((field) => textOf(field['dependsOn']) == id)) {
        _loadingOptions.clear();
      }
    });
    widget.onChanged(Map<String, dynamic>.of(_values));
  }

  Future<List<Map<String, dynamic>>> _options(
    Map<String, dynamic> field,
    String? parent,
  ) {
    final id = textOf(field['id']);
    final key = '$id/${parent ?? ''}';
    return _loadingOptions.putIfAbsent(
      key,
      () => widget.repository.categoryFieldOptions(
        category: widget.categoryId,
        field: id,
        parentValue: parent,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visible = widget.fields.where((field) {
      final parent = textOf(field['dependsOn']);
      return parent.isEmpty ||
          (_values[parent] != null && textOf(_values[parent]).isNotEmpty);
    }).toList();

    if (visible.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 18),
        Text(
          'Detalhes da categoria / Category details',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 10),
        for (final field in visible) ...[
          _field(context, field),
          const SizedBox(height: 12),
        ],
      ],
    );
  }

  Widget _field(BuildContext context, Map<String, dynamic> field) {
    final id = textOf(field['id']);
    final label = textOf(field['label'], id);
    final kind = textOf(field['type'], 'text');
    final required = field['required'] == true;
    final suffix = required ? ' *' : '';
    final help = textOf(field['helpText']);
    if (kind == 'boolean') {
      return FormField<bool>(
        initialValue: _values[id] as bool? ?? false,
        validator: (value) =>
            required && value == null ? 'Required field' : null,
        builder: (state) => SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(label + suffix),
          subtitle: help.isEmpty ? null : Text(help),
          value: _values[id] == true,
          onChanged: (value) {
            state.didChange(value);
            _set(id, value);
          },
        ),
      );
    }

    if (kind == 'select') {
      final parent = textOf(field['dependsOn']);
      final custom = field['allowCustomValue'] == true;
      final existing = listOfObjects(field['options']);
      final future = field['lazyOptions'] == true || parent.isNotEmpty
          ? _options(field, parent.isEmpty ? null : textOf(_values[parent]))
          : Future.value(existing);
      return FutureBuilder<List<Map<String, dynamic>>>(
        future: future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '$label: could not load options',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
                TextButton(
                  onPressed: () {
                    _loadingOptions.clear();
                    setState(() {});
                  },
                  child: const Text('Retry'),
                ),
              ],
            );
          }
          if (!snapshot.hasData) return const LinearProgressIndicator();
          final choices = snapshot.data!;
          if (custom) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextFormField(
                  key: ValueKey('attribute-$id-${widget.categoryId}'),
                  controller: _customControllers.putIfAbsent(
                    id,
                    () => TextEditingController(text: textOf(_values[id])),
                  ),
                  decoration: InputDecoration(
                    labelText: label + suffix,
                    helperText: help.isEmpty ? null : help,
                    hintText: textOf(field['placeholder']),
                  ),
                  onChanged: (value) => _set(id, value),
                  validator: (value) => required && (value ?? '').trim().isEmpty
                      ? 'Required field'
                      : null,
                ),
                if (choices.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Wrap(
                      spacing: 5,
                      runSpacing: 5,
                      children: choices
                          .take(8)
                          .map(
                            (option) => ActionChip(
                              label: Text(textOf(option['label'])),
                              onPressed: () {
                                final value = textOf(option['value']);
                                _customControllers[id]?.text = value;
                                _set(id, value);
                              },
                            ),
                          )
                          .toList(),
                    ),
                  ),
              ],
            );
          }
          final selected = textOf(_values[id]);
          return DropdownButtonFormField<String>(
            key: ValueKey(
              'attribute-$id-${widget.categoryId}-${textOf(_values[parent])}',
            ),
            initialValue:
                choices.any((option) => textOf(option['value']) == selected)
                ? selected
                : null,
            isExpanded: true,
            decoration: InputDecoration(
              labelText: label + suffix,
              helperText: help.isEmpty ? null : help,
            ),
            items: choices
                .map(
                  (option) => DropdownMenuItem(
                    value: textOf(option['value']),
                    child: Text(textOf(option['label'])),
                  ),
                )
                .toList(),
            onChanged: choices.isEmpty ? null : (value) => _set(id, value),
            validator: (_) => required && textOf(_values[id]).isEmpty
                ? 'Required field'
                : null,
          );
        },
      );
    }

    return TextFormField(
      key: ValueKey('attribute-$id-${widget.categoryId}'),
      initialValue: textOf(_values[id]),
      keyboardType: kind == 'number'
          ? const TextInputType.numberWithOptions(decimal: true)
          : TextInputType.text,
      maxLines: kind == 'textarea' ? 3 : 1,
      decoration: InputDecoration(
        labelText: label + suffix,
        hintText: textOf(field['placeholder']),
        helperText: help.isEmpty ? null : help,
        suffixText: textOf(field['unit']).isEmpty
            ? null
            : textOf(field['unit']),
      ),
      onChanged: (raw) {
        if (kind != 'number') {
          _set(id, raw);
          return;
        }
        _set(id, double.tryParse(raw.replaceAll(',', '.')));
      },
      validator: (raw) {
        final value = (raw ?? '').trim();
        if (required && value.isEmpty) return 'Required field';
        if (kind != 'number' || value.isEmpty) return null;
        final number = double.tryParse(value.replaceAll(',', '.'));
        if (number == null) return 'Enter a number';
        final min = (field['min'] as num?)?.toDouble();
        final max = (field['max'] as num?)?.toDouble();
        if (min != null && number < min) return 'Minimum: $min';
        if (max != null && number > max) return 'Maximum: $max';
        return null;
      },
    );
  }
}
