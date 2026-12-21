import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/nada.dart';
import '../data/app.dart';

const emas = Color(0xFFC99A3E);

ThemeData tema(bool gelap) {
  final s = (gelap ? const ColorScheme.dark() : const ColorScheme.light()).copyWith(
    primary: gelap ? const Color(0xFFE0B25A) : const Color(0xFF1E2A5A),
    onPrimary: gelap ? const Color(0xFF171203) : Colors.white,
    secondary: gelap ? const Color(0xFFEBC477) : const Color(0xFF76530F),
    secondaryContainer: gelap ? const Color(0xFF222B4C) : const Color(0xFFF3ECDA),
    onSecondaryContainer: gelap ? const Color(0xFFEEF0FA) : const Color(0xFF1B2140),
    surface: gelap ? const Color(0xFF0E1326) : const Color(0xFFFAF6EC),
    onSurface: gelap ? const Color(0xFFEEF0FA) : const Color(0xFF1B2140),
    onSurfaceVariant: gelap ? const Color(0xFFAAB1CC) : const Color(0xFF575C70),
    surfaceContainer: gelap ? const Color(0xFF171E38) : Colors.white,
    outlineVariant: gelap ? const Color(0xFF2C355A) : const Color(0xFFE6DCC3),
  );
  return ThemeData(
    colorScheme: s,
    fontFamily: 'PlusJakartaSans',
    scaffoldBackgroundColor: s.surface,
    appBarTheme: AppBarTheme(backgroundColor: s.surface, scrolledUnderElevation: 0),
    cardTheme: CardThemeData(
      color: s.surfaceContainer,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16), side: BorderSide(color: s.outlineVariant)),
    ),
    navigationBarTheme: NavigationBarThemeData(
        backgroundColor: s.surfaceContainer, indicatorColor: s.secondaryContainer),
    filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
            minimumSize: const Size.fromHeight(48),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)))),
  );
}

/// Halaman bergulir dengan jarak antar-kartu 12 dan tepi 16.
class Halaman extends StatelessWidget {
  const Halaman({super.key, this.judul, this.aksi, required this.isi, this.bawah});
  final String? judul;
  final List<Widget>? aksi;
  final List<Widget> isi;
  final Widget? bawah;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: judul == null ? null : AppBar(title: Text(judul!), actions: aksi),
        body: SafeArea(
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: isi.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (_, i) => isi[i],
          ),
        ),
        bottomNavigationBar: bawah,
      );
}

class Kartu extends StatelessWidget {
  const Kartu({super.key, this.judul, required this.anak, this.onTap});
  final String? judul;
  final List<Widget> anak;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 10, children: [
              if (judul != null) Text(judul!, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              ...anak,
            ]),
          ),
        ),
      );
}

class Kosong extends StatelessWidget {
  const Kosong({super.key, required this.ikon, required this.teks});
  final IconData ikon;
  final String teks;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
            border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
            borderRadius: BorderRadius.circular(12)),
        child: Row(spacing: 10, children: [Icon(ikon, size: 20), Expanded(child: Text(teks))]),
      );
}

class StatusTashih extends StatelessWidget {
  const StatusTashih({super.key, required this.sudah});
  final bool sudah;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.centerLeft,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
          decoration: BoxDecoration(border: Border.all(color: emas), borderRadius: BorderRadius.circular(99)),
          child: Text(sudah ? 'Sudah ditashih' : 'Perlu ditashih',
              style: TextStyle(
                  fontSize: 12, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.secondary)),
        ),
      );
}

class Arab extends StatelessWidget {
  const Arab(this.teks, {super.key, this.ukuran = 24, this.warna});
  final String teks;
  final double ukuran;
  final Color? warna;

  @override
  Widget build(BuildContext context) => Text(teks,
      textDirection: TextDirection.rtl,
      locale: const Locale('ar'),
      style: TextStyle(fontFamily: 'AmiriQuran', fontSize: ukuran, height: 1.8, color: warna));
}

const tandaIkon = {
  'naik': (Icons.north_east, 'Naik'),
  'turun': (Icons.south_east, 'Turun'),
  'panjang': (Icons.settings_ethernet, 'Panjang'),
  'waqaf': (Icons.circle, 'Waqaf'),
};

/// Menampilkan ayat utuh dari mushaf, kata demi kata (RTL), dengan tanda lagu
/// dari guru di atas kata. [sorot] adalah indeks kata yang disorot.
class Ayat extends StatelessWidget {
  const Ayat({super.key, required this.kata, this.tanda = const {}, this.sorot = const [], this.ketuk});
  final List<String>? kata;
  final Map<String, String> tanda;
  final List<int> sorot;
  final ValueChanged<int>? ketuk;

  @override
  Widget build(BuildContext context) {
    final k = kata;
    if (k == null) {
      return const Kosong(ikon: Icons.menu_book_outlined, teks: 'Teks ayat belum dimuat dari mushaf.');
    }
    final app = AppScope.of(context);
    final s = Theme.of(context).colorScheme;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.end, children: [
        for (var i = 0; i < k.length; i++)
          InkWell(
            onTap: ketuk == null ? null : () => ketuk!(i),
            child: Container(
              color: sorot.contains(i) ? emas.withValues(alpha: 0.28) : null,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                SizedBox(
                    height: 14,
                    child: tanda['$i'] == null
                        ? null
                        : Icon(tandaIkon[tanda['$i']]!.$1,
                            size: tanda['$i'] == 'waqaf' ? 8 : 14,
                            color: s.secondary,
                            semanticLabel: tandaIkon[tanda['$i']]!.$2)),
                Arab(k[i], ukuran: app.ukuranArab),
              ]),
            ),
          ),
      ]),
    );
  }
}

class LegendaTanda extends StatelessWidget {
  const LegendaTanda({super.key});
  @override
  Widget build(BuildContext context) => Wrap(spacing: 14, children: [
        for (final t in tandaIkon.entries)
          Row(mainAxisSize: MainAxisSize.min, spacing: 4, children: [
            Icon(t.value.$1, size: t.key == 'waqaf' ? 8 : 14, color: Theme.of(context).colorScheme.secondary),
            Text(t.value.$2, style: const TextStyle(fontSize: 12)),
          ]),
      ]);
}

/// Grafik kontur nada. Data dari konten JSON atau dari berkas WAV.
class Kontur extends StatefulWidget {
  const Kontur({super.key, this.wav, this.data = const [], required this.judul});
  final String? wav;
  final List<double> data;
  final String judul;

  @override
  State<Kontur> createState() => _KonturState();
}

class _KonturState extends State<Kontur> {
  Future<List<double>>? _f;
  void _muat() {
    final w = widget.wav;
    _f = w != null && w.toLowerCase().endsWith('.wav')
        ? File(w).readAsBytes().then((b) => compute(konturWav, b))
        : Future.value(widget.data);
  }

  @override
  void initState() {
    super.initState();
    _muat();
  }

  @override
  void didUpdateWidget(Kontur lama) {
    super.didUpdateWidget(lama);
    if (lama.wav != widget.wav || !listEquals(lama.data, widget.data)) _muat();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _f,
        builder: (context, s) {
          final d = s.data ?? const <double>[];
          return Column(crossAxisAlignment: CrossAxisAlignment.start, spacing: 4, children: [
            Text(widget.judul, style: const TextStyle(fontSize: 13)),
            if (d.length < 2)
              const Text('Kontur nada belum ada.', style: TextStyle(fontSize: 12))
            else
              Semantics(
                label: 'Grafik ${widget.judul}',
                child: SizedBox(
                    height: 64,
                    width: double.infinity,
                    child: CustomPaint(painter: _Garis(d, Theme.of(context).colorScheme.primary))),
              ),
          ]);
        },
      );
}

class _Garis extends CustomPainter {
  _Garis(this.d, this.warna);
  final List<double> d;
  final Color warna;

  @override
  void paint(Canvas c, Size s) {
    final kuas = Paint()
      ..color = warna
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round;
    final jalur = Path();
    var putus = true;
    for (var i = 0; i < d.length; i++) {
      if (d[i].isNaN) {
        putus = true;
        continue;
      }
      final x = s.width * i / (d.length - 1);
      final y = s.height / 2 - d[i].clamp(-12, 12) * (s.height / 2 - 3) / 12;
      putus ? jalur.moveTo(x, y) : jalur.lineTo(x, y);
      putus = false;
    }
    c.drawPath(jalur, kuas);
  }

  @override
  bool shouldRepaint(_Garis o) => o.d != d || o.warna != warna;
}

/// Penilaian diri. Tidak pernah menyatakan bacaan benar atau salah.
class FormNilai extends StatefulWidget {
  const FormNilai(
      {super.key,
      required this.awal,
      required this.simpan,
      this.judul = 'Nilai diri: 1 (perlu banyak latihan) sampai 5 (sudah mantap)',
      this.tombol = 'Simpan nilai'});
  final String judul, tombol;
  final Map<String, int> awal;
  final Future<void> Function(Map<String, int>) simpan;

  @override
  State<FormNilai> createState() => _FormNilaiState();
}

class _FormNilaiState extends State<FormNilai> {
  late final _n = {...widget.awal};

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(widget.judul, style: const TextStyle(fontSize: 12)),
        for (final a in aspekNilai)
          Row(children: [
            SizedBox(width: 78, child: Text(a, style: const TextStyle(fontSize: 13))),
            Expanded(
              child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                for (var i = 1; i <= 5; i++)
                  Expanded(
                    child: Semantics(
                      selected: _n[a] == i,
                      child: IconButton(
                        tooltip: '$a $i',
                        padding: EdgeInsets.zero,
                        onPressed: () => setState(() => _n[a] = i),
                        icon: CircleAvatar(
                          radius: 15,
                          backgroundColor: _n[a] == i
                              ? Theme.of(context).colorScheme.primary
                              : Theme.of(context).colorScheme.secondaryContainer,
                          foregroundColor: _n[a] == i
                              ? Theme.of(context).colorScheme.onPrimary
                              : Theme.of(context).colorScheme.onSecondaryContainer,
                          child: Text('$i', style: const TextStyle(fontSize: 13)),
                        ),
                      ),
                    ),
                  ),
              ]),
            ),
          ]),
        FilledButton(
            onPressed: _n.length == aspekNilai.length ? () => widget.simpan(_n) : null,
            child: Text(widget.tombol)),
      ]);
}

/// Mencatat lama latihan di sebuah halaman untuk target harian.
mixin CatatWaktu<T extends StatefulWidget> on State<T> {
  final _jam = Stopwatch()..start();
  App? _app;
  late final AppLifecycleListener _hidup;

  @override
  void initState() {
    super.initState();
    // Waktu di latar belakang tidak dihitung sebagai latihan.
    _hidup = AppLifecycleListener(onHide: _jam.stop, onShow: _jam.start);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _app = AppScope.of(context);
  }

  @override
  void dispose() {
    final app = _app, lama = _jam.elapsed;
    // Ditunda agar pendengar tidak diperbarui saat pohon widget dibongkar.
    Future(() => app?.catatLatihan(lama));
    _hidup.dispose();
    super.dispose();
  }
}

Future<void> buka(BuildContext c, Widget halaman) =>
    Navigator.of(c).push(MaterialPageRoute<void>(builder: (_) => halaman));
