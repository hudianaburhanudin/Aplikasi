import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../audio/layar.dart';
import '../audio/pemutar.dart';
import '../audio/perekam.dart';
import '../data/app.dart';
import '../data/konten.dart';
import '../data/simpanan.dart';
import 'umum.dart';

enum Lampu { hijau, kuning, merah }

/// Kuning menyala pada satu menit terakhir, merah saat waktu habis.
Lampu lampu(int sisaDetik) => sisaDetik <= 0 ? Lampu.merah : sisaDetik <= 60 ? Lampu.kuning : Lampu.hijau;

String jam(int detik) => '${detik ~/ 60}:${(detik % 60).toString().padLeft(2, '0')}';

class Simulasi extends StatefulWidget {
  const Simulasi({super.key});
  @override
  State<Simulasi> createState() => _SimulasiState();
}

class _SimulasiState extends State<Simulasi> with CatatWaktu {
  int _menit = 7, _sisa = 7 * 60, _posisi = 0;
  Timer? _t;
  DateTime? _selesai;
  Rekaman? _rekaman;

  /// Lagu di antara Bayati pembuka dan Bayati penutup.
  List<String>? _tengah;

  void _mulai() => setState(() {
        _posisi = 0;
        _sisa = _menit * 60;
        // Dihitung dari jam, agar tetap benar saat layar mati.
        _selesai = DateTime.now().add(Duration(seconds: _sisa));
        _t = Timer.periodic(const Duration(milliseconds: 500), (t) {
          final s = (_selesai!.difference(DateTime.now()).inMilliseconds / 1000).ceil();
          setState(() => _sisa = s < 0 ? 0 : s);
          if (s <= 0) {
            t.cancel();
            tahanLayar(this, false);
          }
        });
        tahanLayar(this, true);
      });

  void _henti() => setState(() {
        _t?.cancel();
        _t = null;
        _sisa = _menit * 60;
        tahanLayar(this, false);
      });

  @override
  void dispose() {
    _t?.cancel();
    tahanLayar(this, false);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final semua = {for (final l in app.konten.lagu) l.id: l};
    final tengah = _tengah ??= ['shoba', 'hijaz', 'nahawand', 'rost', 'sikah'];
    final Lagu buka = semua['bayati']!;
    final susunan = [buka, for (final id in tengah) semua[id]!, buka];
    final jalan = _t != null;
    final menyala = jalan ? lampu(_sisa) : null;

    Widget bola(Lampu l, Color warna, String nama) => Semantics(
          label: 'Lampu $nama ${menyala == l ? 'menyala' : 'padam'}',
          child: Column(spacing: 4, children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: menyala == l ? warna : warna.withValues(alpha: 0.15),
                  border: Border.all(color: warna, width: 2)),
            ),
            Text(nama, style: const TextStyle(fontSize: 12)),
          ]),
        );

    return Halaman(judul: 'Simulasi MTQ', isi: [
      Kartu(anak: [
        Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
          bola(Lampu.hijau, Colors.green, 'Hijau'),
          bola(Lampu.kuning, Colors.amber, 'Kuning'),
          bola(Lampu.merah, Colors.red, 'Merah'),
        ]),
        Text(jam(_sisa), textAlign: TextAlign.center, style: const TextStyle(fontSize: 56, fontWeight: FontWeight.w700)),
        if (!jalan)
          Row(children: [
            Text('Durasi $_menit menit'),
            Expanded(
              child: Slider(
                value: _menit.toDouble(),
                min: 3,
                max: 12,
                divisions: 9,
                onChanged: (v) => setState(() {
                  _menit = v.round();
                  _sisa = _menit * 60;
                }),
              ),
            ),
          ]),
        FilledButton(onPressed: jalan ? _henti : _mulai, child: Text(jalan ? 'Berhenti' : 'Mulai')),
        const Text('Kuning menyala pada menit terakhir. Sesuaikan dengan aturan panitia.',
            style: TextStyle(fontSize: 12)),
      ]),
      Kartu(judul: 'Susunan lagu · ${_posisi + 1} dari ${susunan.length}', anak: [
        for (final (i, l) in susunan.indexed)
          Row(spacing: 8, children: [
            Icon(i == _posisi ? Icons.play_arrow : i < _posisi ? Icons.check : Icons.circle_outlined, size: 18),
            Expanded(
                child: Text(
                    '${i + 1}. ${l.nama}${i == 0 ? ' (pembuka)' : i == susunan.length - 1 ? ' (penutup)' : ''}',
                    style: TextStyle(fontWeight: i == _posisi ? FontWeight.w700 : FontWeight.w400))),
            Arab(l.arab, ukuran: 18),
          ]),
        if (jalan && _posisi < susunan.length - 1)
          OutlinedButton(onPressed: () => setState(() => _posisi++), child: const Text('Lagu berikutnya')),
        if (!jalan) ...[
          const Text('Pilih lagu di tengah. Urutan mengikuti urutan Anda memilih.', style: TextStyle(fontSize: 12)),
          Wrap(spacing: 8, children: [
            for (final l in app.konten.lagu.skip(1))
              FilterChip(
                label: Text(l.nama),
                selected: tengah.contains(l.id),
                onSelected: (v) => setState(() {
                  v ? tengah.add(l.id) : tengah.remove(l.id);
                  _posisi = 0;
                }),
              ),
          ]),
        ],
      ]),
      Kartu(judul: 'Rekam penampilan', anak: [
        TombolRekam(
          pathBaru: app.pathBaru,
          selesai: (path) async {
            final r = await app.tambahRekaman('simulasi', 'Simulasi MTQ', path);
            if (mounted) setState(() => _rekaman = r);
          },
        ),
        if (_rekaman != null) ...[
          Pemutar(key: ValueKey(_rekaman!.id), path: _rekaman!.path),
          const Text('Tersimpan di "Rekaman Saya" untuk dinilai atau dikirim ke ustadz.',
              style: TextStyle(fontSize: 12)),
        ],
      ]),
    ]);
  }
}
