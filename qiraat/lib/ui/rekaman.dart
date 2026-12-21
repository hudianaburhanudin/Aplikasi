import 'package:just_audio/just_audio.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/pemutar.dart';
import '../data/app.dart';
import '../data/simpanan.dart';
import 'kiriman.dart';
import 'umum.dart';

class DaftarRekaman extends StatelessWidget {
  const DaftarRekaman({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Halaman(judul: 'Rekaman Saya', isi: [
      if (app.rekaman.isEmpty)
        const Kosong(ikon: Icons.mic_none, teks: 'Belum ada rekaman. Rekaman disimpan hanya di HP ini.'),
      for (final r in app.rekaman)
        Card(
          child: ListTile(
            title: Text(r.judul),
            subtitle: Text('${hari(r.dibuat)}${r.nilai.isEmpty ? '' : ' · sudah dinilai'}'
                '${app.json('balasan:${App.uid(r)}') == null ? '' : ' · ada nilai ustadz'}'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => buka(context, DetailRekaman(id: r.id)),
          ),
        ),
    ]);
  }
}

class DetailRekaman extends StatefulWidget {
  const DetailRekaman({super.key, required this.id});
  final int id;
  @override
  State<DetailRekaman> createState() => _DetailRekamanState();
}

class _DetailRekamanState extends State<DetailRekaman> {
  AudioPlayer? _banding;

  @override
  void dispose() {
    _banding?.dispose();
    super.dispose();
  }

  Future<void> _hapus(App app, Rekaman r) async {
    final nav = Navigator.of(context);
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Hapus rekaman?'),
        content: const Text('Rekaman yang dihapus tidak bisa dikembalikan.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Hapus')),
        ],
      ),
    );
    if (ya != true) return;
    nav.pop();
    await app.hapusRekaman(r);
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final r = app.rekaman.where((x) => x.id == widget.id).firstOrNull;
    if (r == null) return const Scaffold();
    final guru = app.audioGuru(r.kunci);
    return Halaman(
      judul: r.judul,
      aksi: [IconButton(tooltip: 'Hapus', onPressed: () => _hapus(app, r), icon: const Icon(Icons.delete_outline))],
      isi: [
        Kartu(judul: 'Suara saya', anak: [Pemutar(path: r.path), Kontur(wav: r.path, judul: 'Kontur nada saya')]),
        Kartu(judul: 'Contoh guru', anak: [
          Pemutar(path: guru),
          if (guru != null) ...[
            Kontur(wav: guru, judul: 'Kontur nada guru'),
            OutlinedButton.icon(
              onPressed: () => putarBergantian(_banding ??= AudioPlayer(), guru, r.path),
              icon: const Icon(Icons.compare_arrows),
              label: const Text('Putar bergantian'),
            ),
          ],
        ]),
        Kartu(judul: 'Penilaian diri', anak: [
          FormNilai(
            awal: r.nilai,
            simpan: (n) async {
              final pesan = ScaffoldMessenger.of(context);
              await app.nilaiRekaman(r.id, n);
              pesan.showSnackBar(const SnackBar(content: Text('Nilai disimpan.')));
            },
          ),
        ]),
        KartuUstadz(rekaman: r),
      ],
    );
  }
}
