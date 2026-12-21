import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../audio/pemutar.dart';
import '../data/app.dart';
import '../data/berkas.dart';
import '../data/simpanan.dart';
import 'umum.dart';

Future<void> _bagikan(App app, String nama, Uint8List data) async {
  final f = File('${app.folder.path}/$nama.zip');
  await f.writeAsBytes(data);
  await SharePlus.instance.share(ShareParams(files: [XFile(f.path, mimeType: 'application/zip')]));
}

/// Di halaman rekaman santri: kirim ke ustadz dan lihat balasannya.
class KartuUstadz extends StatelessWidget {
  const KartuUstadz({super.key, required this.rekaman});
  final Rekaman rekaman;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final b = app.json('balasan:${App.uid(rekaman)}') as Map?;
    return Kartu(judul: 'Ustadz pembimbing', anak: [
      if (b == null)
        const Text('Belum ada nilai dari ustadz.')
      else ...[
        for (final e in (b['nilai'] as Map).entries) Text('${e.key}: ${e.value} / 5'),
        if ((b['catatan'] as String).isNotEmpty) Text('Catatan: ${b['catatan']}'),
      ],
      OutlinedButton.icon(
        icon: const Icon(Icons.send_outlined),
        label: const Text('Kirim ke ustadz'),
        onPressed: () async =>
            _bagikan(app, 'kiriman_${App.uid(rekaman)}', await buatKiriman(app, rekaman)),
      ),
    ]);
  }
}

class TombolPaket extends StatelessWidget {
  const TombolPaket({super.key, required this.id, required this.judul});
  final String id, judul;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return OutlinedButton.icon(
      icon: const Icon(Icons.inventory_2_outlined),
      label: Text('Bagikan paket $judul'),
      onPressed: () async => _bagikan(app, 'paket_$id', await buatPaket(app, id)),
    );
  }
}

/// Di Profil: nama santri, buka berkas, dan daftar kiriman (Mode Guru).
class KartuBerkas extends StatefulWidget {
  const KartuBerkas({super.key});
  @override
  State<KartuBerkas> createState() => _KartuBerkasState();
}

class _KartuBerkasState extends State<KartuBerkas> {
  TextEditingController? _nama;

  @override
  void dispose() {
    _nama?.dispose();
    super.dispose();
  }

  Future<void> _buka(App app) async {
    final pesan = ScaffoldMessenger.of(context);
    final f = await FilePicker.pickFile();
    if (f == null) return;
    String hasil;
    try {
      if ((await f.length() ?? 0) > batasBerkas) throw BerkasDitolak('Berkas terlalu besar.');
      hasil = await bukaBerkas(app, await f.readAsBytes());
    } on BerkasDitolak catch (e) {
      hasil = e.pesan;
    }
    pesan.showSnackBar(SnackBar(content: Text(hasil)));
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Kartu(judul: 'Berkas dan kiriman', anak: [
      TextField(
        controller: _nama ??= TextEditingController(text: app.kv['nama']),
        decoration: const InputDecoration(labelText: 'Nama saya (ikut terkirim ke ustadz)'),
        maxLength: 60,
        onChanged: (v) => app.set('nama', v.trim().isEmpty ? null : v.trim()),
      ),
      OutlinedButton.icon(
        onPressed: () => _buka(app),
        icon: const Icon(Icons.folder_open),
        label: const Text('Buka berkas (paket, kiriman, balasan)'),
      ),
      if (app.modeGuru)
        FilledButton(onPressed: () => buka(context, const KirimanSantri()), child: const Text('Kiriman santri')),
    ]);
  }
}

class KirimanSantri extends StatelessWidget {
  const KirimanSantri({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final daftar = app.kv.keys.where((k) => k.startsWith('kiriman:')).toList()..sort((a, b) => b.compareTo(a));
    return Halaman(judul: 'Kiriman santri', isi: [
      if (daftar.isEmpty)
        const Kosong(ikon: Icons.inbox_outlined, teks: 'Belum ada kiriman. Buka berkas kiriman dari Profil.'),
      for (final k in daftar)
        Card(
          child: ListTile(
            title: Text('${(app.json(k) as Map)['nama']}'),
            subtitle: Text('${(app.json(k) as Map)['judul']}'
                '${(app.json(k) as Map)['nilai'] == null ? '' : ' · sudah dinilai'}'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => buka(context, NilaiKiriman(uid: k.substring('kiriman:'.length))),
          ),
        ),
    ]);
  }
}

class NilaiKiriman extends StatefulWidget {
  const NilaiKiriman({super.key, required this.uid});
  final String uid;
  @override
  State<NilaiKiriman> createState() => _NilaiKirimanState();
}

class _NilaiKirimanState extends State<NilaiKiriman> {
  TextEditingController? _catatan;

  @override
  void dispose() {
    _catatan?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final kunci = 'kiriman:${widget.uid}';
    final k = app.json(kunci) as Map?;
    if (k == null) return const Scaffold();
    final path = '${app.folder.path}/kiriman_${widget.uid}.wav';
    final diri = k['nilaiDiri'] as Map;
    _catatan ??= TextEditingController(text: k['catatan'] as String?);
    return Halaman(judul: '${k['nama']} · ${k['judul']}', isi: [
      Kartu(judul: 'Rekaman santri', anak: [Pemutar(path: path), Kontur(wav: path, judul: 'Kontur nada santri')]),
      if (diri.isNotEmpty)
        Kartu(judul: 'Penilaian diri santri', anak: [for (final e in diri.entries) Text('${e.key}: ${e.value} / 5')]),
      Kartu(judul: 'Nilai dan catatan ustadz', anak: [
        TextField(
            controller: _catatan,
            maxLines: 4,
            maxLength: 2000,
            decoration: const InputDecoration(labelText: 'Catatan', border: OutlineInputBorder())),
        FormNilai(
          awal: Map<String, int>.from(k['nilai'] as Map? ?? {}),
          judul: 'Nilai: 1 sampai 5',
          tombol: 'Simpan dan kirim balik',
          simpan: (n) async {
            final catatan = _catatan!.text.trim();
            await app.setJson(kunci, {...k, 'nilai': n, 'catatan': catatan});
            await _bagikan(app, 'balasan_${widget.uid}', buatBalasan(widget.uid, n, catatan));
          },
        ),
      ]),
      TextButton(
        onPressed: () async {
          Navigator.pop(context);
          final f = File(path);
          if (await f.exists()) await f.delete();
          await app.set(kunci, null);
        },
        child: const Text('Hapus kiriman ini'),
      ),
    ]);
  }
}
