import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import '../data/simpanan.dart';
import 'lagu.dart';
import 'simulasi.dart';
import 'umum.dart';

class Beranda extends StatelessWidget {
  const Beranda({super.key, required this.keTab});

  /// 1 = Lagu (tab [sub] 0 Mujawwad / 1 Tartil), 2 = Latihan.
  final void Function(int tab, [int sub]) keTab;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final s = Theme.of(context).colorScheme;
    final (lagu, lanjut) = app.lanjutan;
    final menit = app.detikHariIni ~/ 60;
    final kini = DateTime.now();
    final senin = DateTime(kini.year, kini.month, kini.day - (kini.weekday - 1));

    Widget petak(IconData ikon, String judul, String ket, VoidCallback? aksi) => Expanded(
          child: Kartu(onTap: aksi, anak: [
            Icon(ikon, color: s.secondary),
            Text(judul, style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(ket, style: const TextStyle(fontSize: 12), maxLines: 2),
          ]),
        );

    return Halaman(isi: [
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text("Qira'at bit Taghonni", style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
        Text('Assalamu’alaikum · Tingkat ${app.tingkat}'),
      ]),
      Kartu(judul: 'Lanjutkan latihan', anak: [
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Expanded(child: Text('${lagu.nama} · ${lanjut.nama}', style: const TextStyle(fontSize: 20))),
          Arab(lagu.arab, ukuran: 26, warna: s.secondary),
        ]),
        FilledButton.icon(
            onPressed: () => buka(context, DetailLagu(lagu: lagu, awal: lanjut.id)),
            icon: const Icon(Icons.play_arrow),
            label: const Text('Lanjutkan')),
      ]),
      Kartu(judul: 'Target hari ini', anak: [
        Text('$menit / ${app.targetMenit} menit'),
        LinearProgressIndicator(
            value: (menit / app.targetMenit).clamp(0, 1).toDouble(), minHeight: 8, color: emas),
      ]),
      IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 12, children: [
          petak(Icons.music_note, 'Mujawwad', '7 lagu', () => keTab(1, 0)),
          petak(Icons.repeat, 'Tartil', 'Mulai Juz 30', () => keTab(1, 1)),
        ]),
      ),
      IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 12, children: [
          petak(Icons.fitness_center, 'Latihan Dasar', 'Napas, suara, tajwid', () => keTab(2)),
          petak(app.simulasiTerbuka ? Icons.timer_outlined : Icons.lock_outline, 'Simulasi MTQ',
              app.simulasiTerbuka ? 'Timer dan lampu tanda' : 'Terbuka di tingkat Mahir',
              app.simulasiTerbuka ? () => buka(context, const Simulasi()) : null),
        ]),
      ),
      Kartu(judul: 'Progres minggu ini', anak: [
        SizedBox(
          height: 80,
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            for (final (i, n) in ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Ah'].indexed)
              Expanded(
                child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                  Container(
                    width: 16,
                    height: 4 +
                        52 *
                            ((app.harian[hari(DateTime(senin.year, senin.month, senin.day + i))] ?? 0) /
                                    (app.targetMenit * 60))
                                .clamp(0, 1),
                    decoration: BoxDecoration(color: s.primary, borderRadius: BorderRadius.circular(4)),
                  ),
                  Text(n, style: const TextStyle(fontSize: 12)),
                ]),
              ),
          ]),
        ),
      ]),
    ]);
  }
}
