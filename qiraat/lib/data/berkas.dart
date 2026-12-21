import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:path/path.dart' as p;

import 'app.dart';
import 'simpanan.dart';

/// Pertukaran berkas tanpa server (mis. lewat WhatsApp). Semua berupa ZIP
/// berisi `isi.json` dan audio. Berkas masuk dianggap tidak tepercaya: nama di
/// dalam ZIP tidak pernah dipakai sebagai nama berkas di HP.
const batasBerkas = 100 * 1024 * 1024;
const _ekstensi = {'wav', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'amr', '3gp', 'mp4'};
final _uid = RegExp(r'^santri_\d{1,16}_[0-9a-f]{1,8}$');

class BerkasDitolak implements Exception {
  BerkasDitolak(this.pesan);
  final String pesan;
  @override
  String toString() => pesan;
}

Uint8List _zip(Map<String, Object?> isi, Map<String, List<int>> lampiran) {
  final a = Archive()..addFile(ArchiveFile.string('isi.json', jsonEncode(isi)));
  for (final e in lampiran.entries) {
    a.addFile(ArchiveFile.bytes(e.key, e.value));
  }
  return ZipEncoder().encodeBytes(a);
}

/// Kunci audio/pelajaran milik satu lagu atau surah tartil.
Set<String> _kunciAudio(App app, String id) => {
      for (final l in app.konten.lagu.where((l) => l.id == id))
        for (final t in l.tingkatan) '${l.id}/${t.id}',
      for (final t in app.konten.tartil.where((t) => t.id == id)) 'tartil/${t.id}',
    };

Set<String> _kunciData(App app, String id) => {
      'tingkatan:$id',
      'tashih:$id',
      for (final k in _kunciAudio(app, id)) ...['tanda:$k', 'waktu:$k'],
    };

/// Paket lagu: audio guru, tanda, waktu, urutan tingkatan, dan status tashih.
Future<Uint8List> buatPaket(App app, String id) async {
  final audio = <String, String>{};
  final lampiran = <String, List<int>>{};
  for (final k in _kunciAudio(app, id)) {
    final path = app.audioGuru(k);
    if (path == null) continue;
    final nama = 'audio${lampiran.length}${p.extension(path)}';
    audio[k] = nama;
    lampiran[nama] = await File(path).readAsBytes();
  }
  return _zip({
    'jenis': 'paket',
    'id': id,
    'data': {for (final k in _kunciData(app, id)) if (app.kv[k] != null) k: app.kv[k]},
    'audio': audio,
  }, lampiran);
}

/// Rekaman santri untuk ustadz.
Future<Uint8List> buatKiriman(App app, Rekaman r) async => _zip({
      'jenis': 'kiriman',
      'uid': App.uid(r),
      'nama': app.kv['nama'] ?? 'Santri',
      'judul': r.judul,
      'kunci': r.kunci,
      'nilaiDiri': r.nilai,
    }, {'rekaman.wav': await File(r.path).readAsBytes()});

Uint8List buatBalasan(String uid, Map<String, int> nilai, String catatan) =>
    _zip({'jenis': 'balasan', 'uid': uid, 'nilai': nilai, 'catatan': catatan}, {});

Map<String, int> _nilai(Object? x) => {
      if (x is Map)
        for (final a in aspekNilai)
          if (x[a] case final int n when n >= 1 && n <= 5) a: n,
    };

String _teks(Object? x, int maks) {
  final s = x is String ? x : '';
  return s.length > maks ? s.substring(0, maks) : s;
}

/// Membuka paket, kiriman, atau balasan. Mengembalikan keterangan hasilnya.
Future<String> bukaBerkas(App app, Uint8List data) async {
  if (data.length > batasBerkas) throw BerkasDitolak('Berkas terlalu besar.');
  final Archive a;
  final Map<String, dynamic> isi;
  try {
    a = ZipDecoder().decodeBytes(data);
    if (a.fold<int>(0, (n, f) => n + f.size) > batasBerkas) throw BerkasDitolak('Isi berkas terlalu besar.');
    isi = jsonDecode(utf8.decode(a.findFile('isi.json')!.content)) as Map<String, dynamic>;
  } on BerkasDitolak {
    rethrow;
  } catch (_) {
    throw BerkasDitolak('Ini bukan berkas Qira\'at.');
  }
  Uint8List? lampiran(Object? nama) => nama is String ? a.findFile(nama)?.content : null;

  switch (isi['jenis']) {
    case 'paket':
      final id = _teks(isi['id'], 60);
      final kunci = _kunciAudio(app, id);
      if (kunci.isEmpty) throw BerkasDitolak('Paket untuk lagu yang tidak dikenal.');
      final boleh = _kunciData(app, id);
      final masuk = isi['data'] is Map ? isi['data'] as Map : const {};
      for (final k in boleh) {
        final v = masuk[k];
        if (v == null) continue;
        if (v is! String || !_dataSah(k, v)) throw BerkasDitolak('Isi paket rusak.');
      }
      var jumlah = 0;
      final audio = isi['audio'] is Map ? isi['audio'] as Map : const {};
      for (final k in kunci) {
        final nama = audio[k];
        final isiAudio = lampiran(nama);
        if (isiAudio == null) continue;
        final eks = p.extension(nama as String).replaceFirst('.', '').toLowerCase();
        if (!_ekstensi.contains(eks)) continue;
        await app.simpanAudioGuru(k, isiAudio, eks);
        jumlah++;
      }
      // Setelah audio, karena mengganti audio menghapus waktu lama.
      for (final k in boleh) {
        if (masuk[k] != null) await app.set(k, masuk[k] as String);
      }
      return 'Paket lagu dipasang ($jumlah audio).';

    case 'kiriman':
      if (!app.modeGuru) throw BerkasDitolak('Kiriman santri dibuka lewat Mode Guru.');
      final uid = _teks(isi['uid'], 40);
      final suara = lampiran('rekaman.wav');
      if (!_uid.hasMatch(uid) || suara == null) throw BerkasDitolak('Kiriman rusak.');
      await File(p.join(app.folder.path, 'kiriman_$uid.wav')).writeAsBytes(suara);
      await app.setJson('kiriman:$uid', {
        'nama': _teks(isi['nama'], 60),
        'judul': _teks(isi['judul'], 80),
        'nilaiDiri': _nilai(isi['nilaiDiri']),
      });
      return 'Kiriman diterima. Lihat "Kiriman santri".';

    case 'balasan':
      final uid = _teks(isi['uid'], 40);
      if (!app.rekaman.any((r) => App.uid(r) == uid)) {
        throw BerkasDitolak('Rekaman yang dinilai tidak ada di HP ini.');
      }
      await app.setJson('balasan:$uid', {'nilai': _nilai(isi['nilai']), 'catatan': _teks(isi['catatan'], 2000)});
      return 'Nilai dan catatan ustadz diterima.';
  }
  throw BerkasDitolak('Jenis berkas tidak dikenal.');
}

bool _dataSah(String kunci, String v) {
  try {
    if (kunci.startsWith('tashih:')) return v == '1';
    final x = jsonDecode(v);
    if (kunci.startsWith('waktu:')) return x is List && x.every((n) => n is int);
    if (kunci.startsWith('tanda:')) {
      const tanda = {'naik', 'turun', 'panjang', 'waqaf'};
      return x is Map && x.values.every(tanda.contains);
    }
    return x is List && x.every((t) => t is Map && t['id'] is String && t['nama'] is String);
  } on FormatException {
    return false;
  }
}
