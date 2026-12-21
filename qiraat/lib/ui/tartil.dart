import 'package:material_ui/material_ui.dart';

import '../audio/pemutar.dart';
import '../data/app.dart';
import '../data/konten.dart';
import 'guru.dart';
import 'kiriman.dart';
import 'umum.dart';

/// Pola tartil per ayat: pembuka, tengah, penutup (dibagi menurut jumlah kata).
String bagianPola(int i, int n) => i < (n / 3).ceil()
    ? 'Pembuka'
    : i >= n - (n / 3).floor() && n > 1
        ? 'Penutup'
        : 'Tengah';

class HalamanTartil extends StatefulWidget {
  const HalamanTartil({super.key, required this.tartil});
  final Tartil tartil;

  @override
  State<HalamanTartil> createState() => _HalamanTartilState();
}

class _HalamanTartilState extends State<HalamanTartil> with CatatWaktu {
  int _aktif = 0;
  final _kunciAktif = GlobalKey();

  void _sorot(int i) {
    if (i == _aktif) return;
    setState(() => _aktif = i);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = _kunciAktif.currentContext;
      if (c != null) Scrollable.ensureVisible(c, alignment: 0.2, duration: const Duration(milliseconds: 300));
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = widget.tartil;
    final kunci = 'tartil/${t.id}';
    final waktu = app.waktu(kunci);
    return Scaffold(
      appBar: AppBar(title: Text('${t.namaSurah} · ${app.konten.lagu.firstWhere((l) => l.id == t.lagu).nama}')),
      body: Column(children: [
        Expanded(
          // Column (bukan ListView) agar ayat aktif selalu bisa digulirkan ke layar.
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 12, children: [
              StatusTashih(sudah: app.ditashih(t.id)),
              const Text('Tiap ayat: nada pembuka, tengah, lalu penutup. Ketuk ayat untuk menyorot.'),
              if (app.mushaf.kosong)
                const Ayat(kata: null)
              else
                for (var i = 0; i < t.jumlahAyat; i++) _ayat(app, i),
              if (app.modeGuru) PanelGuruTartil(tartil: t),
              if (app.modeGuru) TombolPaket(id: t.id, judul: t.namaSurah),
            ]),
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: Pemutar(
              path: app.audioGuru(kunci),
              onPosisi: (p) {
                final i = waktu.lastIndexWhere((w) => w <= p.inMilliseconds);
                if (i >= 0 && i < t.jumlahAyat) _sorot(i);
              },
            ),
          ),
        ),
      ]),
    );
  }

  Widget _ayat(App app, int i) {
    final teks = app.mushaf.ayat('${widget.tartil.surah}:${i + 1}');
    final kata = teks == null ? null : pecahKata(teks);
    final aktif = i == _aktif;
    final label = <String, List<int>>{};
    for (var k = 0; k < (kata?.length ?? 0); k++) {
      label.putIfAbsent(bagianPola(k, kata!.length), () => []).add(k);
    }
    return Container(
      key: aktif ? _kunciAktif : null,
      decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: aktif ? emas : Colors.transparent, width: 2)),
      child: Kartu(onTap: () => _sorot(i), anak: [
        Text('Ayat ${i + 1}', style: const TextStyle(fontSize: 12)),
        Ayat(kata: kata),
        if (aktif && kata != null)
          Directionality(
            textDirection: TextDirection.rtl,
            child: Wrap(spacing: 8, runSpacing: 8, children: [
              for (final e in label.entries)
                Column(children: [
                  Text(e.key, textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 11)),
                  Arab([for (final k in e.value) kata[k]].join(' '), ukuran: 18),
                ]),
            ]),
          ),
      ]),
    );
  }
}
