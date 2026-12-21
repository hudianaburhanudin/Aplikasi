import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import 'kiriman.dart';
import 'umum.dart';

class Profil extends StatelessWidget {
  const Profil({super.key});

  Future<void> _guru(BuildContext context, App app) async {
    if (app.modeGuru) {
      app.modeGuru = false;
      await app.set('modeGuru', null);
      return;
    }
    final pin = await showDialog<String>(context: context, builder: (_) => _Pin(baru: app.kv['pin'] == null));
    if (pin == null || pin.length < 4 || !context.mounted) return;
    if (app.kv['pin'] != null && app.kv['pin'] != pin) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('PIN salah.')));
      return;
    }
    app.modeGuru = true;
    await app.set('pin', pin);
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Halaman(judul: 'Profil dan Pengaturan', isi: [
      Kartu(judul: 'Tampilan', anak: [
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Mode gelap'),
          value: app.gelap,
          onChanged: (v) => app.set('gelap', v ? '1' : null),
        ),
        const Text('Ukuran huruf Arab'),
        Slider(
          value: app.ukuranArab,
          min: 24,
          max: 48,
          divisions: 6,
          label: '${app.ukuranArab.round()}',
          onChanged: (v) => app.set('ukuranArab', '$v'),
        ),
        Center(child: Arab('بياتي', ukuran: app.ukuranArab)),
      ]),
      Kartu(judul: 'Latihan', anak: [
        Text('Target harian: ${app.targetMenit} menit'),
        Slider(
          value: app.targetMenit.toDouble(),
          min: 5,
          max: 60,
          divisions: 11,
          onChanged: (v) => app.set('target', '${v.round()}'),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Bebas pilih pelajaran'),
          subtitle: const Text('Untuk santri yang sudah dibimbing.'),
          value: app.kv['bebas'] == '1',
          onChanged: (v) => app.set('bebas', v ? '1' : null),
        ),
      ]),
      Kartu(judul: 'Mode Guru', anak: [
        const Text('Unggah audio, isi tanda lagu, ubah tingkatan, dan tashih. Berlaku di HP ini.'),
        OutlinedButton(
            onPressed: () => _guru(context, app), child: Text(app.modeGuru ? 'Keluar Mode Guru' : 'Masuk Mode Guru')),
      ]),
      const KartuBerkas(),
      const Kartu(judul: 'Tentang', anak: [
        Text('Tanpa iklan. Rekaman disimpan di HP ini. Teks Al-Qur’an: Tanzil.net.'),
        Text('Aplikasi tidak menilai bacaan benar atau salah. Belajarlah kepada guru.'),
      ]),
    ]);
  }
}

class _Pin extends StatefulWidget {
  const _Pin({required this.baru});
  final bool baru;
  @override
  State<_Pin> createState() => _PinState();
}

class _PinState extends State<_Pin> {
  final _c = TextEditingController();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: Text(widget.baru ? 'Buat PIN guru (min. 4 angka)' : 'PIN guru'),
        content: TextField(controller: _c, obscureText: true, keyboardType: TextInputType.number, autofocus: true),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Batal')),
          TextButton(onPressed: () => Navigator.pop(context, _c.text), child: const Text('Masuk')),
        ],
      );
}
