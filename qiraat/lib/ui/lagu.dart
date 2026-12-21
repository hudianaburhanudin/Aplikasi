import 'package:material_ui/material_ui.dart';

import '../audio/pemutar.dart';
import '../data/app.dart';
import '../data/konten.dart';
import 'guru.dart';
import 'kiriman.dart';
import 'pelajaran.dart';
import 'tartil.dart';
import 'umum.dart';

class DaftarLagu extends StatelessWidget {
  const DaftarLagu({super.key, required this.sub, required this.pilihSub});
  final int sub;
  final ValueChanged<int> pilihSub;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final s = Theme.of(context).colorScheme;
    Widget baris(String nomor, String judul, String ket, String arab, IconData ikon, VoidCallback aksi) => Card(
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            onTap: aksi,
            leading: CircleAvatar(
                backgroundColor: s.secondaryContainer, foregroundColor: s.onSecondaryContainer, child: Text(nomor)),
            title: Text(judul, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text(ket),
            trailing: Row(mainAxisSize: MainAxisSize.min, spacing: 8, children: [
              Arab(arab, ukuran: 20, warna: s.secondary),
              Icon(ikon, size: 20),
            ]),
          ),
        );
    return Halaman(judul: 'Lagu', isi: [
      SegmentedButton<int>(
        segments: const [
          ButtonSegment(value: 0, label: Text('Mujawwad')),
          ButtonSegment(value: 1, label: Text('Tartil')),
        ],
        selected: {sub},
        onSelectionChanged: (v) => pilihSub(v.first),
      ),
      if (sub == 0)
        for (final (i, l) in app.konten.lagu.indexed)
          baris(
              '${i + 1}',
              l.nama,
              '${l.tingkatan.length} tingkatan · ${l.tingkat}${app.laguSelesai(l) ? ' · selesai' : ''}',
              l.arab,
              app.laguTerbuka(l) ? Icons.chevron_right : Icons.lock_outline,
              () => buka(context, DetailLagu(lagu: l)))
      else
        for (final t in app.konten.tartil)
          baris(
              '${t.surah}',
              t.namaSurah,
              '${t.jumlahAyat} ayat · lagu ${app.konten.lagu.firstWhere((l) => l.id == t.lagu).nama}',
              t.arab,
              Icons.chevron_right,
              () => buka(context, HalamanTartil(tartil: t))),
    ]);
  }
}

class DetailLagu extends StatefulWidget {
  const DetailLagu({super.key, required this.lagu, this.awal});
  final Lagu lagu;
  final String? awal;

  @override
  State<DetailLagu> createState() => _DetailLaguState();
}

class _DetailLaguState extends State<DetailLagu> {
  late String? _pilih = widget.awal;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final l = widget.lagu;
    final daftar = app.tingkatan(l);
    final t = daftar.firstWhere((x) => x.id == _pilih, orElse: () => daftar.first);
    final kunci = App.kunciPelajaran(l, t);
    final teks = t.ayat == null ? null : app.mushaf.ayat(t.ayat!);
    final terbuka = app.terbuka(l, t);
    return Halaman(
      judul: l.nama,
      aksi: [
        Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Arab(l.arab, ukuran: 26, warna: Theme.of(context).colorScheme.secondary)),
      ],
      isi: [
        Kartu(judul: 'Karakter dan letak penggunaan', anak: [
          StatusTashih(sudah: app.ditashih(l.id)),
          Text(l.karakter),
          Text(l.penggunaan),
        ]),
        Wrap(spacing: 8, children: [
          for (final x in daftar)
            ChoiceChip(
              label: Text(x.nama),
              avatar: app.selesai(App.kunciPelajaran(l, x))
                  ? const Icon(Icons.check, size: 16)
                  : app.terbuka(l, x)
                      ? null
                      : const Icon(Icons.lock_outline, size: 16),
              showCheckmark: false,
              selected: x.id == t.id,
              onSelected: (_) => setState(() => _pilih = x.id),
            ),
        ]),
        Kartu(judul: 'Contoh guru · ${t.nama}', anak: [
          if (t.ket.isNotEmpty) Text(t.ket, style: const TextStyle(fontSize: 13)),
          Pemutar(key: ValueKey(kunci), path: app.audioGuru(kunci)),
        ]),
        Kartu(judul: 'Ayat latihan${t.ayat == null ? '' : ' · QS ${t.ayat}'}', anak: [
          Ayat(
              kata: teks == null ? null : pecahKata(teks),
              tanda: Map<String, String>.from(app.json('tanda:$kunci') as Map? ?? {})),
          const LegendaTanda(),
          if (app.json('tanda:$kunci') == null)
            const Text('Tanda naik, turun, dan panjang belum diisi guru.', style: TextStyle(fontSize: 12)),
        ]),
        Kartu(anak: [
          Kontur(wav: app.audioGuru(kunci), data: t.kontur, judul: 'Kontur nada contoh guru'),
          const Text('Alat bantu saja, bukan penentu benar atau salah.', style: TextStyle(fontSize: 12)),
        ]),
        FilledButton.icon(
          onPressed: terbuka ? () => buka(context, Pelajaran(lagu: l, tingkatan: t)) : null,
          icon: Icon(terbuka ? Icons.mic : Icons.lock_outline),
          label: Text(terbuka ? 'Tirukan' : 'Selesaikan tingkatan sebelumnya'),
        ),
        if (app.modeGuru) PanelGuru(lagu: l, tingkatan: t),
        if (app.modeGuru) TombolPaket(id: l.id, judul: l.nama),
      ],
    );
  }
}
