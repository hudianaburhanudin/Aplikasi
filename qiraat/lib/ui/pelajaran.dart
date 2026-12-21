import 'package:just_audio/just_audio.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/pemutar.dart';
import '../audio/perekam.dart';
import '../data/app.dart';
import '../data/konten.dart';
import '../data/simpanan.dart';
import 'umum.dart';

enum Langkah { dengar, potongan, gabung, rekam, nilai }

const _nama = ['Dengar', 'Potongan', 'Satu ayat', 'Rekam', 'Nilai'];

/// Alur: dengar -> tirukan per potongan -> gabung satu ayat -> rekam -> nilai.
class Pelajaran extends StatefulWidget {
  const Pelajaran({super.key, required this.lagu, required this.tingkatan});
  final Lagu lagu;
  final Tingkatan tingkatan;

  @override
  State<Pelajaran> createState() => _PelajaranState();
}

class _PelajaranState extends State<Pelajaran> with CatatWaktu {
  Langkah _l = Langkah.dengar;
  int _p = 0;
  Rekaman? _rekaman;
  bool _sudahCoba = false;
  AudioPlayer? _banding;

  @override
  void dispose() {
    _banding?.dispose();
    super.dispose();
  }

  void _pindah(Langkah l) => setState(() {
        _l = l;
        _p = 0;
        _sudahCoba = false;
      });

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = widget.tingkatan;
    final kunci = App.kunciPelajaran(widget.lagu, t);
    final teks = t.ayat == null ? null : app.mushaf.ayat(t.ayat!);
    final kata = teks == null ? null : pecahKata(teks);
    final bagian = kata == null ? <List<int>>[] : potongan(kata);
    final perPotong = _l == Langkah.potongan && bagian.isNotEmpty;
    final guru = app.audioGuru(kunci);
    final waktu = app.waktu(kunci);
    Duration? mulai, akhir;
    if (perPotong && _p < waktu.length) {
      mulai = Duration(milliseconds: waktu[_p]);
      if (_p + 1 < waktu.length) akhir = Duration(milliseconds: waktu[_p + 1]);
    }
    final terakhir = !perPotong || _p >= bagian.length - 1;

    Widget maju(String label, VoidCallback? aksi) => FilledButton(onPressed: aksi, child: Text(label));

    return Halaman(judul: '${widget.lagu.nama} · ${t.nama}', isi: [
      Row(spacing: 6, children: [
        for (final x in Langkah.values)
          Expanded(
            child: Column(spacing: 4, children: [
              Container(
                  height: 6,
                  color: x.index <= _l.index ? emas : Theme.of(context).colorScheme.outlineVariant),
              FittedBox(child: Text(_nama[x.index], style: const TextStyle(fontSize: 11))),
            ]),
          ),
      ]),
      if (_l != Langkah.nilai)
        Kartu(judul: perPotong ? 'Potongan ${_p + 1} dari ${bagian.length}' : 'Ayat', anak: [
          Ayat(
              kata: kata,
              tanda: Map<String, String>.from(app.json('tanda:$kunci') as Map? ?? {}),
              sorot: perPotong ? bagian[_p] : const []),
        ]),
      if (_l != Langkah.nilai)
        Kartu(judul: 'Contoh guru', anak: [
          Pemutar(path: guru, mulai: mulai, akhir: akhir),
          if (perPotong && guru != null && mulai == null)
            const Text('Waktu potongan belum ditandai guru; audio diputar utuh.', style: TextStyle(fontSize: 12)),
        ]),
      if (_l == Langkah.potongan || _l == Langkah.gabung)
        Kartu(judul: 'Suara saya (latihan, tidak disimpan)', anak: [
          _Coba(key: ValueKey('$_l$_p'), guru: guru, mulai: mulai, akhir: akhir, selesai: () => setState(() => _sudahCoba = true)),
        ]),
      if (_l == Langkah.rekam)
        Kartu(judul: 'Rekam satu ayat', anak: [
          TombolRekam(
            pathBaru: app.pathBaru,
            selesai: (path) async {
              final r = await app.tambahRekaman(kunci, '${widget.lagu.nama} · ${t.nama}', path);
              if (mounted) setState(() => _rekaman = r);
            },
          ),
          if (_rekaman != null) ...[
            Pemutar(key: ValueKey(_rekaman!.id), path: _rekaman!.path),
            Kontur(wav: _rekaman!.path, judul: 'Kontur nada saya'),
            if (guru != null)
              OutlinedButton.icon(
                onPressed: () => putarBergantian(_banding ??= AudioPlayer(), guru, _rekaman!.path),
                icon: const Icon(Icons.compare_arrows),
                label: const Text('Putar bergantian'),
              ),
          ],
        ]),
      if (_l == Langkah.nilai && _rekaman != null)
        Kartu(judul: 'Penilaian diri', anak: [
          Pemutar(path: _rekaman!.path),
          FormNilai(
            awal: const {},
            simpan: (n) async {
              final navigator = Navigator.of(context);
              final pesan = ScaffoldMessenger.of(context);
              await app.nilaiRekaman(_rekaman!.id, n);
              await app.set('selesai:$kunci', DateTime.now().toIso8601String());
              pesan.showSnackBar(const SnackBar(content: Text('Pelajaran selesai. Berikutnya terbuka.')));
              navigator.pop();
            },
          ),
        ]),
      switch (_l) {
        Langkah.dengar => maju('Sudah saya dengar', () => _pindah(Langkah.potongan)),
        Langkah.potongan => maju(terakhir ? 'Gabungkan satu ayat' : 'Potongan berikutnya', () {
            if (terakhir) {
              _pindah(Langkah.gabung);
            } else {
              setState(() {
                _p++;
                _sudahCoba = false;
              });
            }
          }),
        Langkah.gabung => maju(_sudahCoba ? 'Lanjut merekam' : 'Lanjut tanpa mencoba', () => _pindah(Langkah.rekam)),
        Langkah.rekam => maju('Nilai rekaman', _rekaman == null ? null : () => _pindah(Langkah.nilai)),
        Langkah.nilai => const SizedBox.shrink(),
      },
    ]);
  }
}

/// Rekaman percobaan: dengar, rekam, bandingkan.
class _Coba extends StatefulWidget {
  const _Coba({super.key, this.guru, this.mulai, this.akhir, required this.selesai});
  final String? guru;
  final Duration? mulai, akhir;
  final VoidCallback selesai;

  @override
  State<_Coba> createState() => _CobaState();
}

class _CobaState extends State<_Coba> {
  String? _path;
  int _ke = 0; // berkasnya selalu sama, jadi pemutar diganti tiap rekaman baru
  AudioPlayer? _banding;

  @override
  void dispose() {
    _banding?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Column(spacing: 8, children: [
      TombolRekam(
        pathBaru: () => '${app.folder.path}/coba.wav',
        selesai: (p) async {
          if (!mounted) return;
          setState(() {
            _path = p;
            _ke++;
          });
          widget.selesai();
        },
      ),
      if (_path != null) Pemutar(key: ValueKey(_ke), path: _path),
      if (_path != null && widget.guru != null)
        OutlinedButton.icon(
          onPressed: () => putarBergantian(_banding ??= AudioPlayer(), widget.guru!, _path!,
              mulai: widget.mulai, akhir: widget.akhir),
          icon: const Icon(Icons.compare_arrows),
          label: const Text('Bandingkan bergantian'),
        ),
    ]);
  }
}
