import 'dart:convert';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:path/path.dart' as p;

import 'konten.dart';
import 'simpanan.dart';

const aspekNilai = ['Tajwid', 'Fashahah', 'Lagu', 'Suara', 'Napas'];

/// Keadaan aplikasi: konten JSON, mushaf, dan data lokal.
class App extends ChangeNotifier {
  App(this.konten, this.mushaf, this.db, this.folder);
  final Konten konten;
  final Mushaf mushaf;
  final Simpanan db;
  final Directory folder;

  Map<String, String> kv = {};
  List<Rekaman> rekaman = [];
  Map<String, int> harian = {};
  bool modeGuru = false;

  Future<void> muat() async {
    kv = await db.semuaKv();
    rekaman = await db.rekaman();
    harian = await db.harian();
    notifyListeners();
  }

  Future<void> set(String k, String? v) async {
    await db.tulis(k, v);
    v == null ? kv.remove(k) : kv[k] = v;
    notifyListeners();
  }

  dynamic json(String k) => kv[k] == null ? null : jsonDecode(kv[k]!);
  Future<void> setJson(String k, Object? v) => set(k, v == null ? null : jsonEncode(v));

  bool get gelap => kv['gelap'] == '1';
  double get ukuranArab => double.tryParse(kv['ukuranArab'] ?? '') ?? 30;
  int get targetMenit => int.tryParse(kv['target'] ?? '') ?? 15;
  int get detikHariIni => harian[hari(DateTime.now())] ?? 0;

  Future<void> catatLatihan(Duration d) async {
    if (d.inSeconds < 1) return;
    await db.tambahDetik(d.inSeconds);
    harian = await db.harian();
    notifyListeners();
  }

  /// Nama dan urutan tingkatan bisa diubah guru.
  List<Tingkatan> tingkatan(Lagu l) {
    final ubah = json('tingkatan:${l.id}') as List?;
    if (ubah == null) return l.tingkatan;
    final asal = {for (final t in l.tingkatan) t.id: t};
    final hasil = <Tingkatan>[];
    for (final u in ubah) {
      final t = asal.remove(u['id']);
      if (t != null) hasil.add(t.ganti(u['nama'] as String));
    }
    return [...hasil, ...asal.values];
  }

  bool ditashih(String id) => kv['tashih:$id'] == '1';

  static String kunciPelajaran(Lagu l, Tingkatan t) => '${l.id}/${t.id}';
  bool selesai(String kunci) => kv['selesai:$kunci'] != null;

  /// Pelajaran terbuka berurutan. Tidak ada ambang nilai.
  bool terbuka(Lagu l, Tingkatan t) {
    if (modeGuru || kv['bebas'] == '1') return true;
    for (final x in tingkatan(l)) {
      if (x.id == t.id) return true;
      if (!selesai(kunciPelajaran(l, x))) return false;
    }
    return true;
  }

  // ---- audio guru ----
  String? audioGuru(String kunci) {
    final nama = kv['audio:$kunci'];
    if (nama == null) return null;
    final path = p.join(folder.path, nama);
    return File(path).existsSync() ? path : null;
  }

  Future<void> simpanAudioGuru(String kunci, List<int> data, String ekstensi) async {
    await hapusAudioGuru(kunci);
    final nama = 'guru_${kunci.replaceAll('/', '_')}_${DateTime.now().millisecondsSinceEpoch}.$ekstensi';
    await File(p.join(folder.path, nama)).writeAsBytes(data);
    await set('audio:$kunci', nama);
  }

  Future<void> hapusAudioGuru(String kunci) async {
    final lama = audioGuru(kunci);
    if (lama != null) await File(lama).delete();
    await set('waktu:$kunci', null);
    await set('audio:$kunci', null);
  }

  /// Waktu mulai (ms) tiap potongan atau ayat, ditandai guru.
  List<int> waktu(String kunci) => [for (final x in json('waktu:$kunci') as List? ?? []) x as int];

  // ---- rekaman santri ----
  String pathBaru() => p.join(folder.path, 'santri_${DateTime.now().millisecondsSinceEpoch}.wav');

  Future<Rekaman> tambahRekaman(String kunci, String judul, String path) async {
    final id = await db.tambahRekaman(kunci, judul, path);
    rekaman = await db.rekaman();
    notifyListeners();
    return rekaman.firstWhere((r) => r.id == id);
  }

  Future<void> nilaiRekaman(int id, Map<String, int> n) async {
    await db.nilai(id, n);
    rekaman = await db.rekaman();
    notifyListeners();
  }

  Future<void> hapusRekaman(Rekaman r) async {
    final f = File(r.path);
    if (await f.exists()) await f.delete();
    await db.hapusRekaman(r.id);
    rekaman = await db.rekaman();
    notifyListeners();
  }
}

class AppScope extends InheritedNotifier<App> {
  const AppScope({super.key, required App app, required super.child}) : super(notifier: app);
  static App of(BuildContext c) => c.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
