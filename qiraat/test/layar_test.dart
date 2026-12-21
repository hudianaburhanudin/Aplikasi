// Menjalankan halaman pada ukuran HP kecil dan mengambil tangkapan layar:
//   flutter test --update-goldens test/layar_test.dart
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qiraat/data/app.dart';
import 'package:qiraat/data/konten.dart';
import 'package:qiraat/data/simpanan.dart';
import 'package:qiraat/main.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

Future<void> huruf(String nama, List<String> berkas) async {
  final l = FontLoader(nama);
  for (final f in berkas) {
    l.addFont(Future.value(ByteData.sublistView(File(f).readAsBytesSync())));
  }
  await l.load();
}

void main() {
  testWidgets('semua halaman tampil tanpa luapan', (tester) async {
    sqfliteFfiInit();
    final dir = Directory.systemTemp.createTempSync();
    late App app;
    await tester.runAsync(() async {
      await huruf('PlusJakartaSans', ['assets/fonts/PJS-400.ttf', 'assets/fonts/PJS-700.ttf']);
      await huruf('AmiriQuran', ['assets/fonts/AmiriQuran.ttf']);
      final sdk = Platform.environment['FLUTTER_ROOT'];
      await huruf('MaterialIcons', ['$sdk/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf']);
      final mushaf = File('assets/quran/quran-uthmani.txt');
      app = App(
        Konten.parse(File('assets/konten/konten.json').readAsStringSync()),
        Mushaf.parse(mushaf.existsSync() ? mushaf.readAsStringSync() : ''),
        await Simpanan.buka(pabrik: databaseFactoryFfiNoIsolate, path: inMemoryDatabasePath),
        dir,
      );
      await app.muat();
    });
    tester.view.physicalSize = const Size(720, 1520);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);

    Future<void> tunggu() async {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pumpAndSettle();
    }

    Future<void> foto(String nama) async {
      await tunggu();
      expect(tester.takeException(), isNull, reason: nama);
      if (autoUpdateGoldenFiles) {
        await expectLater(find.byType(MaterialApp), matchesGoldenFile('layar/$nama.png'));
      }
    }

    Future<void> ketuk(Finder f) async {
      await tester.ensureVisible(f.first);
      await tester.pumpAndSettle();
      await tester.tap(f.first);
      await tunggu();
    }

    Finder tab(String n) => find.descendant(of: find.byType(NavigationBar), matching: find.text(n));

    await tester.pumpWidget(Qiraat(app: app));
    await foto('1-beranda');
    await ketuk(tab('Lagu'));
    await foto('2-lagu');
    await ketuk(find.text('Bayati'));
    await foto('3-detail');
    await tester.scrollUntilVisible(find.text('Tirukan'), 300, scrollable: find.byType(Scrollable).last);
    await ketuk(find.text('Tirukan'));
    await foto('4-pelajaran');
    await tester.pageBack();
    await tunggu();
    await tester.pageBack();
    await tunggu();
    await ketuk(find.text('Tartil'));
    await ketuk(find.text("An-Naba'"));
    await foto('5-tartil');
    await tester.pageBack();
    await tunggu();
    await ketuk(tab('Latihan'));
    await foto('6-latihan');
    await ketuk(tab('Rekaman'));
    await foto('7-rekaman');
    await ketuk(tab('Profil'));
    await foto('8-profil');

    await tester.runAsync(() => app.set('bebas', '1'));
    await ketuk(tab('Latihan'));
    await ketuk(find.text('Simulasi MTQ'));
    await foto('a-simulasi');
    await tester.pageBack();
    await tunggu();

    // Kiriman santri (Mode Guru).
    app.modeGuru = true;
    await tester.runAsync(() => app.setJson('kiriman:santri_1_ab',
        {'nama': 'Ahmad', 'judul': 'Bayati · Qarar', 'nilaiDiri': {'Tajwid': 3}}));
    await ketuk(tab('Profil'));
    await tester.scrollUntilVisible(find.text('Kiriman santri'), 300, scrollable: find.byType(Scrollable).first);
    await ketuk(find.text('Kiriman santri'));
    await ketuk(find.text('Ahmad'));
    await foto('b-nilai-ustadz');
    await tester.pageBack();
    await tunggu();
    await tester.pageBack();
    await tunggu();

    // Mode Guru dan mode gelap.
    app.modeGuru = true;
    await tester.runAsync(() => app.set('gelap', '1'));
    await ketuk(tab('Lagu'));
    await ketuk(find.text('Mujawwad'));
    await ketuk(find.text('Bayati'));
    await tester.scrollUntilVisible(find.text('Materi sudah ditashih'), 300, scrollable: find.byType(Scrollable).last);
    await foto('9-guru-gelap');
  });
}
