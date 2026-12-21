import 'dart:async';

import 'package:just_audio/just_audio.dart';
import 'package:material_ui/material_ui.dart';

import '../ui/umum.dart';

/// Pemutar: kecepatan 0,5x-1x (nada tetap), ulang A-B, dan ulang otomatis.
/// [mulai] dan [akhir] membatasi pemutaran pada satu potongan.
class Pemutar extends StatefulWidget {
  const Pemutar({super.key, required this.path, this.mulai, this.akhir, this.onPosisi});
  final String? path;
  final Duration? mulai, akhir;
  final ValueChanged<Duration>? onPosisi;

  @override
  State<Pemutar> createState() => _PemutarState();
}

class _PemutarState extends State<Pemutar> {
  AudioPlayer? _p;
  final _langganan = <StreamSubscription<Object?>>[];
  Duration _posisi = Duration.zero, _lama = Duration.zero;
  Duration? _a, _b;
  double _laju = 1;
  bool _ulang = false, _main = false;

  Future<AudioPlayer> _siap() async {
    if (_p != null) return _p!;
    final p = AudioPlayer();
    _p = p;
    _lama = await p.setFilePath(widget.path!) ?? Duration.zero;
    _langganan.add(p.positionStream.listen((x) {
      final akhir = _b ?? widget.akhir;
      if (akhir != null && x >= akhir && p.playing) {
        p.seek(_a ?? widget.mulai ?? Duration.zero);
        if (_b == null && !_ulang) p.pause();
      }
      widget.onPosisi?.call(x);
      if (mounted) setState(() => _posisi = x);
    }));
    _langganan.add(p.playerStateStream.listen((s) {
      if (s.processingState == ProcessingState.completed) {
        p.pause();
        p.seek(widget.mulai ?? Duration.zero);
      }
      if (mounted) setState(() => _main = s.playing);
    }));
    await p.setSpeed(_laju);
    await p.setLoopMode(_ulang && widget.akhir == null ? LoopMode.one : LoopMode.off);
    if (widget.mulai != null) await p.seek(widget.mulai);
    return p;
  }

  void _lepas() {
    for (final l in _langganan) {
      l.cancel();
    }
    _langganan.clear();
    _p?.dispose();
    _p = null;
    _posisi = _lama = Duration.zero;
    _a = _b = null;
    _main = false;
  }

  @override
  void didUpdateWidget(Pemutar lama) {
    super.didUpdateWidget(lama);
    if (lama.path != widget.path || lama.mulai != widget.mulai || lama.akhir != widget.akhir) _lepas();
  }

  @override
  void dispose() {
    _lepas();
    super.dispose();
  }

  Future<void> _putar() async {
    final p = await _siap();
    if (p.playing) {
      await p.pause();
    } else {
      final akhir = widget.akhir;
      if (akhir != null && p.position >= akhir) await p.seek(widget.mulai ?? Duration.zero);
      unawaited(p.play());
    }
  }

  void _ab() => setState(() {
        if (_a == null) {
          _a = _posisi;
        } else if (_b == null && _posisi > _a!) {
          _b = _posisi;
          _p?.seek(_a);
        } else {
          _a = _b = null;
        }
      });

  @override
  Widget build(BuildContext context) {
    if (widget.path == null) return const Kosong(ikon: Icons.mic_off_outlined, teks: 'Audio belum tersedia');
    final maks = _lama.inMilliseconds.toDouble();
    Widget tombol(String teks, VoidCallback aksi, bool aktif, String ket) => Tooltip(
          message: ket,
          child: OutlinedButton(
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(52, 44),
              padding: const EdgeInsets.symmetric(horizontal: 8),
              backgroundColor: aktif ? Theme.of(context).colorScheme.secondaryContainer : null,
            ),
            onPressed: aksi,
            child: Text(teks),
          ),
        );
    return Column(children: [
      Row(children: [
        IconButton.filled(
          tooltip: _main ? 'Jeda' : 'Putar',
          iconSize: 28,
          onPressed: _putar,
          icon: Icon(_main ? Icons.pause : Icons.play_arrow),
        ),
        Expanded(
          child: Slider(
            value: maks == 0 ? 0 : _posisi.inMilliseconds.clamp(0, maks).toDouble(),
            max: maks == 0 ? 1 : maks,
            onChanged: maks == 0 ? null : (v) => _p?.seek(Duration(milliseconds: v.round())),
          ),
        ),
      ]),
      Wrap(spacing: 8, children: [
        tombol('${_laju.toString().replaceAll('.0', '').replaceAll('.', ',')}x', () {
          setState(() => _laju = _laju == 1 ? 0.5 : _laju + 0.25 > 1 ? 1 : _laju + 0.25);
          _p?.setSpeed(_laju);
        }, _laju != 1, 'Kecepatan'),
        tombol(_a == null ? 'A-B' : _b == null ? 'B?' : 'A-B ✓', _ab, _a != null, 'Ulang dari titik A ke B'),
        tombol('Ulang', () {
          setState(() => _ulang = !_ulang);
          _p?.setLoopMode(_ulang && widget.akhir == null ? LoopMode.one : LoopMode.off);
        }, _ulang, 'Ulang otomatis'),
      ]),
    ]);
  }
}

/// Memutar contoh guru lalu rekaman santri bergantian.
Future<void> putarBergantian(AudioPlayer p, String guru, String santri, {Duration? mulai, Duration? akhir}) async {
  await p.setLoopMode(LoopMode.off);
  await p.setFilePath(guru);
  if (mulai != null || akhir != null) await p.setClip(start: mulai, end: akhir);
  await p.play();
  await p.stop();
  await p.setFilePath(santri);
  await p.play();
  await p.stop();
}
