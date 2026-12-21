import 'package:flutter/services.dart';

const _kanal = MethodChannel('qiraat/layar');
final _pemakai = <Object>{};

/// Menahan layar tetap menyala selama masih ada yang memerlukan.
Future<void> tahanLayar(Object siapa, bool tahan) async {
  tahan ? _pemakai.add(siapa) : _pemakai.remove(siapa);
  try {
    await _kanal.invokeMethod<void>('tahan', _pemakai.isNotEmpty);
  } on MissingPluginException {
    // Bukan Android (mis. saat uji otomatis).
  }
}
