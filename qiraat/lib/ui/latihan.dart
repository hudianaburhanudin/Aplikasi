import 'dart:async';
import 'dart:io';

import 'package:just_audio/just_audio.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/nada.dart';
import '../data/app.dart';
import 'simulasi.dart';
import 'umum.dart';

class Latihan extends StatelessWidget {
  const Latihan({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Halaman(judul: 'Latihan Dasar', isi: [
      const Pernapasan(),
      const Pemanasan(),
      Card(
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Icon(app.simulasiTerbuka ? Icons.timer_outlined : Icons.lock_outline),
          title: const Text('Simulasi MTQ', style: TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text(app.simulasiTerbuka
              ? 'Bayati pembuka sampai Bayati penutup'
              : 'Terbuka di tingkat Mahir, atau nyalakan "Bebas pilih pelajaran"'),
          onTap: app.simulasiTerbuka ? () => buka(context, const Simulasi()) : null,
        ),
      ),
      for (final b in app.konten.latihan)
        Card(
          clipBehavior: Clip.antiAlias,
          child: ExpansionTile(
            shape: const Border(),
            title: Text(b.judul, style: const TextStyle(fontWeight: FontWeight.w700)),
            children: [
              const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: StatusTashih(sudah: false)),
              for (final (j, k) in b.butir) ListTile(title: Text(j), subtitle: Text(k)),
            ],
          ),
        ),
    ]);
  }
}

/// (fase, sisa detik) pada detik ke-[d] dari siklus tarik-tahan-lepas.
(String, int) faseNapas(int d, {int tarik = 4, int tahan = 4, int lepas = 8}) {
  final x = d % (tarik + tahan + lepas);
  if (x < tarik) return ('Tarik', tarik - x);
  if (x < tarik + tahan) return ('Tahan', tarik + tahan - x);
  return ('Lepas', tarik + tahan + lepas - x);
}

class Pernapasan extends StatefulWidget {
  const Pernapasan({super.key});
  @override
  State<Pernapasan> createState() => _PernapasanState();
}

class _PernapasanState extends State<Pernapasan> {
  Timer? _t;
  int _d = 0;

  void _tekan() => setState(() {
        if (_t != null) {
          _t!.cancel();
          _t = null;
          unawaited(AppScope.of(context).catatLatihan(Duration(seconds: _d)));
          _d = 0;
        } else {
          _t = Timer.periodic(const Duration(seconds: 1), (_) => setState(() => _d++));
        }
      });

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (fase, sisa) = faseNapas(_d);
    return Kartu(judul: 'Pernapasan', anak: [
      Center(
        child: Container(
          width: 148,
          height: 148,
          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: emas, width: 10)),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            Text('$sisa', style: const TextStyle(fontSize: 36, fontWeight: FontWeight.w700)),
            Text(fase),
          ]),
        ),
      ),
      const Text('Tarik 4 · Tahan 4 · Lepas 8 detik', textAlign: TextAlign.center),
      const Text('Berhenti bila pusing.', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w700)),
      FilledButton(onPressed: _tekan, child: Text(_t == null ? 'Mulai' : 'Berhenti')),
    ]);
  }
}

class Pemanasan extends StatefulWidget {
  const Pemanasan({super.key});
  @override
  State<Pemanasan> createState() => _PemanasanState();
}

class _PemanasanState extends State<Pemanasan> {
  AudioPlayer? _p;

  Future<void> _putar(double dasar) async {
    const semiton = [1.0, 1.1225, 1.2599, 1.3348, 1.4983, 1.6818, 1.8877, 2.0];
    final f = File('${AppScope.of(context).folder.path}/nada.wav');
    final p = _p ??= AudioPlayer();
    await p.stop();
    await f.writeAsBytes(wavNada([for (final r in semiton) dasar * r], detik: 0.8));
    await p.setFilePath(f.path);
    await p.play();
  }

  @override
  void dispose() {
    _p?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Kartu(judul: 'Pemanasan suara', anak: [
        const Text('Ikuti tangga nada dengan "aaa" secara lembut, dari rendah ke tinggi.'),
        Wrap(spacing: 8, children: [
          for (final (n, f) in [('Rendah', 130.81), ('Sedang', 174.61), ('Tinggi', 220.0)])
            OutlinedButton.icon(
                onPressed: () => _putar(f), icon: const Icon(Icons.play_arrow), label: Text(n)),
          TextButton(onPressed: () => _p?.stop(), child: const Text('Berhenti')),
        ]),
      ]);
}
