import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qiraat/audio/nada.dart';
import 'package:qiraat/data/app.dart';
import 'package:qiraat/data/berkas.dart';
import 'package:qiraat/data/konten.dart';
import 'package:qiraat/data/simpanan.dart';
import 'package:qiraat/ui/latihan.dart';
import 'package:qiraat/ui/simulasi.dart';
import 'package:qiraat/ui/tartil.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  sqfliteFfiInit();
  final konten = Konten.parse(File('assets/konten/konten.json').readAsStringSync());

  // Bukan ayat: huruf contoh untuk menguji pemecahan teks.
  const contoh = 'ابجد هوز ۚ حطي كلمن سعفص قرشت ثخذ ضظغ';

  test('pemecahan kata tidak mengubah teks', () {
    final k = pecahKata(contoh);
    expect(k.join(' '), contoh);
    expect(k[1], 'هوز ۚ');
    final b = potongan(k);
    expect(b.expand((x) => x), List.generate(k.length, (i) => i));
    expect(b.first, [0, 1], reason: 'berhenti di tanda waqaf');
  });

  test('format Tanzil, komentar diabaikan', () {
    final m = Mushaf.parse('1|1|$contoh\n\n# catatan | hak | cipta');
    expect(m.ayat('1:1'), contoh);
    expect(m.ayat('1:2'), isNull);
  });

  test('mushaf terpasang lengkap dan rujukan konten ada', () {
    final isi = File('assets/quran/quran-uthmani.txt').readAsStringSync();
    final m = Mushaf.parse(isi);
    final baris = isi.split('\n').where((b) => RegExp(r'^\d+\|\d+\|').hasMatch(b)).toList();
    expect(baris.length, 6236);
    for (final b in baris) {
      final [s, a, ...] = b.split('|');
      final teks = m.ayat('$s:$a')!;
      expect(pecahKata(teks).join(' '), teks);
    }
    for (final l in konten.lagu) {
      for (final t in l.tingkatan) {
        expect(m.ayat(t.ayat!), isNotNull, reason: '${l.id}/${t.id}');
      }
    }
    for (final t in konten.tartil) {
      expect(m.ayat('${t.surah}:${t.jumlahAyat}'), isNotNull);
      expect(m.ayat('${t.surah}:${t.jumlahAyat + 1}'), isNull);
    }
  });

  test('konten: 7 lagu dan tingkatannya', () {
    expect(konten.lagu.map((l) => l.nama),
        ['Bayati', 'Shoba', 'Hijaz', 'Nahawand', 'Rost', 'Jiharkah', 'Sikah']);
    expect(konten.lagu.map((l) => l.tingkatan.length), [4, 4, 3, 4, 3, 3, 4]);
  });

  test('lampu simulasi', () {
    expect([lampu(61), lampu(60), lampu(0)], [Lampu.hijau, Lampu.kuning, Lampu.merah]);
    expect(jam(65), '1:05');
  });

  test('paket, kiriman, balasan antar HP; berkas asing ditolak', () async {
    Future<App> hp(String nama) async {
      final dir = Directory.systemTemp.createTempSync(nama);
      addTearDown(() => dir.deleteSync(recursive: true));
      final db = await Simpanan.buka(pabrik: databaseFactoryFfi, path: '${dir.path}/a.db');
      addTearDown(db.db.close);
      return App(konten, Mushaf.parse(''), db, dir);
    }

    final guru = await hp('guru'), santri = await hp('santri');
    await guru.simpanAudioGuru('bayati/qarar', [1, 2, 3], 'mp3');
    await guru.setJson('waktu:bayati/qarar', [0, 900]);
    await guru.setJson('tanda:bayati/qarar', {'1': 'naik'});
    await guru.set('tashih:bayati', '1');
    await bukaBerkas(santri, await buatPaket(guru, 'bayati'));
    expect(File(santri.audioGuru('bayati/qarar')!).readAsBytesSync(), [1, 2, 3]);
    expect(santri.waktu('bayati/qarar'), [0, 900]);
    expect(santri.ditashih('bayati'), isTrue);

    final path = santri.pathBaru();
    File(path).writeAsBytesSync([9, 9]);
    await santri.set('nama', 'Ahmad');
    final r = await santri.tambahRekaman('bayati/qarar', 'Bayati · Qarar', path);
    final kiriman = await buatKiriman(santri, r);
    await expectLater(bukaBerkas(guru, kiriman), throwsA(isA<BerkasDitolak>()), reason: 'perlu Mode Guru');
    guru.modeGuru = true;
    await bukaBerkas(guru, kiriman);
    expect((guru.json('kiriman:${App.uid(r)}') as Map)['nama'], 'Ahmad');

    await bukaBerkas(santri, buatBalasan(App.uid(r), {'Tajwid': 4, 'Lagu': 99}, 'Baik'));
    final b = santri.json('balasan:${App.uid(r)}') as Map;
    expect(b['nilai'], {'Tajwid': 4});
    expect(b['catatan'], 'Baik');

    Uint8List zip(Map<String, Object> isi) =>
        ZipEncoder().encodeBytes(Archive()..addFile(ArchiveFile.string('isi.json', jsonEncode(isi))));
    for (final jahat in [
      Uint8List.fromList([1, 2, 3]),
      zip({'jenis': 'kiriman', 'uid': '../../x'}),
      zip({'jenis': 'paket', 'id': 'tidak-ada'}),
      zip({'jenis': 'paket', 'id': 'bayati', 'data': {'waktu:bayati/qarar': '{"a":1}'}}),
      buatBalasan('santri_1_ab', {}, ''),
    ]) {
      await expectLater(bukaBerkas(guru, jahat), throwsA(isA<BerkasDitolak>()));
    }
    await bukaBerkas(santri, zip({'jenis': 'paket', 'id': 'bayati', 'data': {'pin': '0000'}}));
    expect(santri.kv['pin'], isNull, reason: 'kunci di luar daftar diabaikan');
  });

  test('pola tartil dan fase napas', () {
    expect([for (var i = 0; i < 6; i++) bagianPola(i, 6)],
        ['Pembuka', 'Pembuka', 'Tengah', 'Tengah', 'Penutup', 'Penutup']);
    expect(faseNapas(0), ('Tarik', 4));
    expect(faseNapas(4), ('Tahan', 4));
    expect(faseNapas(15), ('Lepas', 1));
  });

  test('kontur nada mengikuti naiknya nada', () {
    final k = konturWav(wavNada([220, 440])).where((x) => !x.isNaN).toList();
    expect(k.last - k.first, closeTo(12, 0.5));
    expect(konturWav(Uint8List(10)), isEmpty);
  });

  test('pelajaran terbuka berurutan, urutan bisa diubah, data tersimpan', () async {
    final dir = Directory.systemTemp.createTempSync();
    final db = await Simpanan.buka(pabrik: databaseFactoryFfi, path: '${dir.path}/a.db');
    final app = App(konten, Mushaf.parse(''), db, dir);
    final l = konten.lagu.first;
    final [a, b, ...] = l.tingkatan;
    expect(app.terbuka(l, a), isTrue);
    expect(app.terbuka(l, b), isFalse);
    await app.set('selesai:${App.kunciPelajaran(l, a)}', 'x');
    expect(app.terbuka(l, b), isTrue);
    final shoba = konten.lagu[1];
    expect(app.laguTerbuka(shoba), isFalse);
    expect(app.simulasiTerbuka, isFalse);
    for (final t in l.tingkatan) {
      await app.set('selesai:${App.kunciPelajaran(l, t)}', 'x');
    }
    expect(app.laguTerbuka(shoba), isTrue);
    expect(app.lanjutan.$1.id, 'shoba');

    await app.setJson('tingkatan:bayati', [
      {'id': b.id, 'nama': 'Nawa versi guru'},
      {'id': a.id, 'nama': a.nama},
    ]);
    expect(app.tingkatan(l).map((t) => t.nama).take(2), ['Nawa versi guru', 'Qarar']);
    expect(app.tingkatan(l).length, 4);

    await app.catatLatihan(const Duration(seconds: 70));
    await app.catatLatihan(const Duration(seconds: 50));
    expect(app.detikHariIni, 120);

    final file = File('${dir.path}/r.wav')..writeAsBytesSync([1]);
    final r = await app.tambahRekaman('bayati/qarar', 'Uji', file.path);
    await app.nilaiRekaman(r.id, {'Tajwid': 4});
    expect(app.rekaman.single.nilai, {'Tajwid': 4});
    await app.hapusRekaman(app.rekaman.single);
    expect(file.existsSync(), isFalse);
    expect(app.rekaman, isEmpty);

    await app.simpanAudioGuru('bayati/qarar', [1, 2], 'mp3');
    expect(app.audioGuru('bayati/qarar'), endsWith('.mp3'));
    await app.hapusAudioGuru('bayati/qarar');
    expect(app.audioGuru('bayati/qarar'), isNull);
    await db.db.close();
    dir.deleteSync(recursive: true);
  });
}
