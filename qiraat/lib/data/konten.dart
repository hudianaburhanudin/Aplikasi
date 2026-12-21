import 'dart:convert';

class Tingkatan {
  Tingkatan(this.id, this.nama, {this.ayat, this.ket = '', this.kontur = const []});
  factory Tingkatan.fromJson(Map<String, dynamic> j) => Tingkatan(
        j['id'] as String,
        j['nama'] as String,
        ayat: j['ayat'] as String?,
        ket: j['ket'] as String? ?? '',
        kontur: [for (final n in j['kontur'] as List? ?? []) (n as num).toDouble()],
      );
  final String id;
  final String nama;

  /// Rujukan "surah:ayat". Teksnya selalu diambil dari berkas mushaf.
  final String? ayat;
  final String ket;
  final List<double> kontur;

  Tingkatan ganti(String namaBaru) => Tingkatan(id, namaBaru, ayat: ayat, ket: ket, kontur: kontur);
}

class Lagu {
  Lagu.fromJson(Map<String, dynamic> j)
      : id = j['id'] as String,
        nama = j['nama'] as String,
        arab = j['arab'] as String,
        tersedia = j['tersedia'] as bool,
        karakter = j['karakter'] as String,
        penggunaan = j['penggunaan'] as String,
        tingkatan = [for (final t in j['tingkatan'] as List) Tingkatan.fromJson(t as Map<String, dynamic>)];
  final String id, nama, arab, karakter, penggunaan;
  final bool tersedia;
  final List<Tingkatan> tingkatan;
}

class Tartil {
  Tartil.fromJson(Map<String, dynamic> j)
      : id = j['id'] as String,
        surah = j['surah'] as int,
        jumlahAyat = j['jumlahAyat'] as int,
        namaSurah = j['namaSurah'] as String,
        arab = j['arab'] as String,
        lagu = j['lagu'] as String;
  final String id, namaSurah, arab, lagu;
  final int surah, jumlahAyat;
}

class Bab {
  Bab.fromJson(Map<String, dynamic> j)
      : judul = j['judul'] as String,
        butir = [for (final b in j['butir'] as List) ((b as List)[0] as String, b[1] as String)];
  final String judul;
  final List<(String, String)> butir;
}

class Konten {
  Konten(this.lagu, this.tartil, this.latihan);
  factory Konten.parse(String teks) {
    final j = jsonDecode(teks) as Map<String, dynamic>;
    List<T> daftar<T>(String k, T Function(Map<String, dynamic>) f) =>
        [for (final x in j[k] as List) f(x as Map<String, dynamic>)];
    return Konten(daftar('lagu', Lagu.fromJson), daftar('tartil', Tartil.fromJson), daftar('latihan', Bab.fromJson));
  }
  final List<Lagu> lagu;
  final List<Tartil> tartil;
  final List<Bab> latihan;
}

/// Teks mushaf dalam format Tanzil "surah|ayat|teks". Teks tidak diubah.
class Mushaf {
  Mushaf.parse(String isi) {
    for (final baris in const LineSplitter().convert(isi)) {
      final a = baris.indexOf('|');
      final b = baris.indexOf('|', a + 1);
      if (baris.startsWith('#') || a < 0 || b < 0) continue;
      _ayat['${baris.substring(0, a)}:${baris.substring(a + 1, b)}'] = baris.substring(b + 1);
    }
  }
  final Map<String, String> _ayat = {};
  String? ayat(String rujukan) => _ayat[rujukan];
  bool get kosong => _ayat.isEmpty;
}

final _huruf = RegExp(r'[\u0621-\u064A\u0671-\u06D3]');
final _waqaf = RegExp(r'[\u06D6-\u06DC]');

/// Memecah ayat menjadi kata. Tanda yang berdiri sendiri (mis. tanda waqaf)
/// ikut kata sebelumnya, sehingga gabungan semua kata sama dengan teks asal.
List<String> pecahKata(String teks) {
  final hasil = <String>[];
  for (final k in teks.split(' ')) {
    if (hasil.isNotEmpty && !_huruf.hasMatch(k)) {
      hasil.last = '${hasil.last} $k';
    } else {
      hasil.add(k);
    }
  }
  return hasil;
}

/// Potongan untuk ditirukan: berhenti di tanda waqaf atau paling banyak [maks] kata.
List<List<int>> potongan(List<String> kata, {int maks = 4}) {
  final hasil = <List<int>>[];
  var ini = <int>[];
  for (var i = 0; i < kata.length; i++) {
    ini.add(i);
    final sisa = kata.length - i - 1;
    if (_waqaf.hasMatch(kata[i]) || (ini.length >= maks && sisa > 1)) {
      hasil.add(ini);
      ini = [];
    }
  }
  if (ini.isNotEmpty) hasil.add(ini);
  return hasil;
}
