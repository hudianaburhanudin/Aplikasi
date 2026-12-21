import 'dart:convert';

import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

class Rekaman {
  Rekaman.fromMap(Map<String, Object?> m)
      : id = m['id'] as int,
        kunci = m['kunci'] as String,
        judul = m['judul'] as String,
        path = m['path'] as String,
        dibuat = DateTime.parse(m['dibuat'] as String),
        nilai = m['nilai'] == null
            ? {}
            : (jsonDecode(m['nilai'] as String) as Map).map((k, v) => MapEntry(k as String, v as int));
  final int id;
  final String kunci, judul, path;
  final DateTime dibuat;
  final Map<String, int> nilai;
}

String hari(DateTime t) => '${t.year}-${t.month.toString().padLeft(2, '0')}-${t.day.toString().padLeft(2, '0')}';

class Simpanan {
  Simpanan(this.db);
  final Database db;

  static Future<Simpanan> buka({DatabaseFactory? pabrik, String? path}) async {
    final f = pabrik ?? databaseFactory;
    final db = await f.openDatabase(
      path ?? p.join(await f.getDatabasesPath(), 'qiraat.db'),
      options: OpenDatabaseOptions(
        version: 1,
        onCreate: (db, _) async {
          await db.execute('CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)');
          await db.execute('CREATE TABLE rekaman(id INTEGER PRIMARY KEY AUTOINCREMENT, kunci TEXT, '
              'judul TEXT, path TEXT, dibuat TEXT, nilai TEXT)');
          await db.execute('CREATE TABLE harian(tanggal TEXT PRIMARY KEY, detik INTEGER NOT NULL)');
        },
      ),
    );
    return Simpanan(db);
  }

  Future<Map<String, String>> semuaKv() async =>
      {for (final r in await db.query('kv')) r['k'] as String: r['v'] as String};

  Future<void> tulis(String k, String? v) async {
    if (v == null) {
      await db.delete('kv', where: 'k = ?', whereArgs: [k]);
    } else {
      await db.insert('kv', {'k': k, 'v': v}, conflictAlgorithm: ConflictAlgorithm.replace);
    }
  }

  Future<List<Rekaman>> rekaman() async =>
      [for (final r in await db.query('rekaman', orderBy: 'id DESC')) Rekaman.fromMap(r)];

  Future<int> tambahRekaman(String kunci, String judul, String path) => db.insert(
      'rekaman', {'kunci': kunci, 'judul': judul, 'path': path, 'dibuat': DateTime.now().toIso8601String()});

  Future<void> nilai(int id, Map<String, int> n) =>
      db.update('rekaman', {'nilai': jsonEncode(n)}, where: 'id = ?', whereArgs: [id]);

  Future<void> hapusRekaman(int id) => db.delete('rekaman', where: 'id = ?', whereArgs: [id]);

  Future<Map<String, int>> harian() async =>
      {for (final r in await db.query('harian')) r['tanggal'] as String: r['detik'] as int};

  Future<void> tambahDetik(int detik) => db.transaction((t) async {
        final tgl = hari(DateTime.now());
        await t.rawInsert('INSERT OR IGNORE INTO harian(tanggal, detik) VALUES(?, 0)', [tgl]);
        await t.rawUpdate('UPDATE harian SET detik = detik + ? WHERE tanggal = ?', [detik, tgl]);
      });
}
