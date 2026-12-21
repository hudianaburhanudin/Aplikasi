import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:just_audio/just_audio.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/perekam.dart';
import '../data/app.dart';
import '../data/konten.dart';
import 'umum.dart';

/// Unggah atau rekam contoh guru, lalu tandai waktu potongan/ayat.
class AudioGuru extends StatelessWidget {
  const AudioGuru({super.key, required this.kunci, required this.jumlah, required this.satuan});
  final String kunci, satuan;
  final int jumlah;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final path = app.audioGuru(kunci);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 8, children: [
      const Text('Unggah hanya rekaman yang Anda miliki izinnya.', style: TextStyle(fontSize: 12)),
      OutlinedButton.icon(
        icon: const Icon(Icons.upload_file),
        label: const Text('Unggah audio guru'),
        onPressed: () async {
          final f = await FilePicker.pickFile(type: FileType.audio);
          if (f == null) return;
          await app.simpanAudioGuru(kunci, await f.readAsBytes(), (f.extension ?? 'm4a').toLowerCase());
        },
      ),
      TombolRekam(
        pathBaru: () => '${app.folder.path}/guru_sementara.wav',
        selesai: (p) async => app.simpanAudioGuru(kunci, await File(p).readAsBytes(), 'wav'),
      ),
      if (path != null) ...[
        if (jumlah > 0)
          OutlinedButton.icon(
            icon: const Icon(Icons.timer_outlined),
            label: Text('Tandai waktu $satuan (${app.waktu(kunci).length}/$jumlah)'),
            onPressed: () => showDialog<void>(
                context: context,
                builder: (_) => _Penanda(app: app, kunci: kunci, path: path, jumlah: jumlah, satuan: satuan)),
          ),
        TextButton(onPressed: () => app.hapusAudioGuru(kunci), child: const Text('Hapus audio ini')),
      ],
    ]);
  }
}

class _Penanda extends StatefulWidget {
  const _Penanda(
      {required this.app, required this.kunci, required this.path, required this.jumlah, required this.satuan});
  final App app;
  final String kunci, path, satuan;
  final int jumlah;

  @override
  State<_Penanda> createState() => _PenandaState();
}

class _PenandaState extends State<_Penanda> {
  final _p = AudioPlayer();
  final _waktu = <int>[];

  @override
  void initState() {
    super.initState();
    _p.setFilePath(widget.path).then((_) => _p.play());
  }

  @override
  void dispose() {
    _p.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text('Tandai awal tiap ${widget.satuan}'),
        content: Text(_waktu.length < widget.jumlah
            ? 'Tekan "Tandai" tepat saat ${widget.satuan} ${_waktu.length + 1} mulai terdengar.'
            : 'Semua sudah ditandai.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Batal')),
          if (_waktu.length < widget.jumlah)
            FilledButton.tonal(
                onPressed: () => setState(() => _waktu.add(_p.position.inMilliseconds)), child: const Text('Tandai')),
          TextButton(
            onPressed: _waktu.isEmpty
                ? null
                : () async {
                    final nav = Navigator.of(context);
                    await widget.app.setJson('waktu:${widget.kunci}', _waktu);
                    nav.pop();
                  },
            child: const Text('Simpan'),
          ),
        ],
      );
}

class PanelGuru extends StatelessWidget {
  const PanelGuru({super.key, required this.lagu, required this.tingkatan});
  final Lagu lagu;
  final Tingkatan tingkatan;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final kunci = App.kunciPelajaran(lagu, tingkatan);
    final teks = tingkatan.ayat == null ? null : app.mushaf.ayat(tingkatan.ayat!);
    final kata = teks == null ? null : pecahKata(teks);
    final tanda = Map<String, String>.from(app.json('tanda:$kunci') as Map? ?? {});
    return Kartu(judul: 'Mode Guru · ${tingkatan.nama}', anak: [
      AudioGuru(kunci: kunci, jumlah: kata == null ? 0 : potongan(kata).length, satuan: 'potongan'),
      const Text('Ketuk kata untuk mengganti tandanya:'),
      Ayat(
        kata: kata,
        tanda: tanda,
        ketuk: (i) {
          final urut = tandaIkon.keys.toList();
          final n = urut.indexOf(tanda['$i'] ?? '') + 1;
          n == urut.length ? tanda.remove('$i') : tanda['$i'] = urut[n];
          app.setJson('tanda:$kunci', tanda.isEmpty ? null : tanda);
        },
      ),
      OutlinedButton(
          onPressed: () => showDialog<void>(context: context, builder: (_) => _Urutan(app: app, lagu: lagu)),
          child: const Text('Ubah nama dan urutan tingkatan')),
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text('Materi sudah ditashih'),
        value: app.ditashih(lagu.id),
        onChanged: (v) => app.set('tashih:${lagu.id}', v ? '1' : null),
      ),
    ]);
  }
}

class PanelGuruTartil extends StatelessWidget {
  const PanelGuruTartil({super.key, required this.tartil});
  final Tartil tartil;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Kartu(judul: 'Mode Guru', anak: [
      AudioGuru(kunci: 'tartil/${tartil.id}', jumlah: tartil.jumlahAyat, satuan: 'ayat'),
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        title: const Text('Materi sudah ditashih'),
        value: app.ditashih(tartil.id),
        onChanged: (v) => app.set('tashih:${tartil.id}', v ? '1' : null),
      ),
    ]);
  }
}

class _Urutan extends StatefulWidget {
  const _Urutan({required this.app, required this.lagu});
  final App app;
  final Lagu lagu;

  @override
  State<_Urutan> createState() => _UrutanState();
}

class _UrutanState extends State<_Urutan> {
  late final _d = [for (final t in widget.app.tingkatan(widget.lagu)) (t.id, TextEditingController(text: t.nama))];

  @override
  void dispose() {
    for (final (_, c) in _d) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Nama dan urutan'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            for (var i = 0; i < _d.length; i++)
              Row(key: ValueKey(_d[i].$1), children: [
                Expanded(child: TextField(controller: _d[i].$2)),
                IconButton(
                  tooltip: 'Naikkan',
                  onPressed: i == 0 ? null : () => setState(() => _d.insert(i - 1, _d.removeAt(i))),
                  icon: const Icon(Icons.arrow_upward),
                ),
              ]),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Batal')),
          TextButton(
            onPressed: () async {
              final nav = Navigator.of(context);
              await widget.app.setJson('tingkatan:${widget.lagu.id}', [
                for (final (id, c) in _d)
                  {'id': id, 'nama': c.text.trim().isEmpty ? id : c.text.trim()}
              ]);
              nav.pop();
            },
            child: const Text('Simpan'),
          ),
        ],
      );
}
