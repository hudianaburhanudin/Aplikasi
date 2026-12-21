import 'dart:math';
import 'dart:typed_data';

/// Kontur nada (dalam semiton relatif terhadap median) dari WAV PCM 16-bit.
/// Hanya alat bantu visual, bukan penilaian bacaan. NaN berarti hening.
List<double> konturWav(Uint8List b) {
  if (b.length < 44 || String.fromCharCodes(b, 0, 4) != 'RIFF') return [];
  final d = ByteData.sublistView(b);
  var pos = 12, kanal = 1, rate = 16000, bit = 16;
  int? awal, panjang;
  while (pos + 8 <= b.length) {
    final id = String.fromCharCodes(b, pos, pos + 4);
    final n = d.getUint32(pos + 4, Endian.little);
    if (id == 'fmt ') {
      kanal = d.getUint16(pos + 10, Endian.little);
      rate = d.getUint32(pos + 12, Endian.little);
      bit = d.getUint16(pos + 22, Endian.little);
    } else if (id == 'data') {
      awal = pos + 8;
      panjang = min(n == 0 ? b.length : n, b.length - pos - 8);
      break;
    }
    pos += 8 + n + (n & 1);
  }
  if (awal == null || bit != 16 || kanal < 1) return [];
  // Diturunkan ke sekitar 8 kHz agar ringan di HP lama.
  final lompat = max(1, rate ~/ 8000);
  final r = rate / lompat;
  final s = <double>[
    for (var i = awal; i + 1 < awal + panjang!; i += 2 * kanal * lompat) d.getInt16(i, Endian.little) / 32768
  ];
  const jendela = 400;
  final minLag = r ~/ 800, maxLag = r ~/ 70;
  // Paling banyak ~200 titik.
  final geser = max(jendela, (s.length - jendela - maxLag) ~/ 200);
  final hz = <double>[];
  for (var m = 0; m + jendela + maxLag < s.length; m += geser) {
    var energi = 0.0;
    for (var i = 0; i < jendela; i++) {
      energi += s[m + i] * s[m + i];
    }
    if (energi / jendela < 0.0002) {
      hz.add(double.nan);
      continue;
    }
    final kor = List<double>.filled(maxLag + 1, 0);
    var puncak = 0.0;
    for (var lag = minLag; lag <= maxLag; lag++) {
      var c = 0.0, e = 0.0;
      for (var i = 0; i < jendela; i++) {
        c += s[m + i] * s[m + i + lag];
        e += s[m + i + lag] * s[m + i + lag];
      }
      kor[lag] = c / sqrt(energi * e + 1e-12);
      puncak = max(puncak, kor[lag]);
    }
    var pilih = -1;
    if (puncak > 0.6) {
      for (var lag = minLag + 1; lag < maxLag; lag++) {
        if (kor[lag] >= 0.9 * puncak && kor[lag] >= kor[lag - 1] && kor[lag] >= kor[lag + 1]) {
          pilih = lag;
          break;
        }
      }
    }
    hz.add(pilih < 0 ? double.nan : r / pilih);
  }
  final ada = hz.where((x) => !x.isNaN).toList()..sort();
  if (ada.isEmpty) return [];
  final median = ada[ada.length ~/ 2];
  return [for (final f in hz) f.isNaN ? double.nan : 12 * log(f / median) / ln2];
}

/// Nada sinus untuk pemanasan suara (bukan suara bacaan).
Uint8List wavNada(List<double> frekuensi, {double detik = 1.0, int rate = 16000}) {
  final n = (detik * rate).round();
  final data = ByteData(44 + frekuensi.length * n * 2);
  void teks(int o, String s) {
    for (var i = 0; i < s.length; i++) {
      data.setUint8(o + i, s.codeUnitAt(i));
    }
  }

  teks(0, 'RIFF');
  data.setUint32(4, data.lengthInBytes - 8, Endian.little);
  teks(8, 'WAVEfmt ');
  data.setUint32(16, 16, Endian.little);
  data.setUint16(20, 1, Endian.little);
  data.setUint16(22, 1, Endian.little);
  data.setUint32(24, rate, Endian.little);
  data.setUint32(28, rate * 2, Endian.little);
  data.setUint16(32, 2, Endian.little);
  data.setUint16(34, 16, Endian.little);
  teks(36, 'data');
  data.setUint32(40, data.lengthInBytes - 44, Endian.little);
  var o = 44;
  for (final f in frekuensi) {
    for (var i = 0; i < n; i++) {
      final halus = min(1.0, min(i, n - i) / (rate * 0.05));
      data.setInt16(o, (sin(2 * pi * f * i / rate) * halus * 9000).round(), Endian.little);
      o += 2;
    }
  }
  return data.buffer.asUint8List();
}
