import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';

import 'data/app.dart';
import 'data/konten.dart';
import 'data/simpanan.dart';
import 'ui/beranda.dart';
import 'ui/lagu.dart';
import 'ui/latihan.dart';
import 'ui/profil.dart';
import 'ui/rekaman.dart';
import 'ui/umum.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  String mushaf = '';
  try {
    mushaf = await rootBundle.loadString('assets/quran/quran-uthmani.txt');
  } on FlutterError {
    // Berkas mushaf belum dipasang: halaman menampilkan keterangan.
  }
  final app = App(
    Konten.parse(await rootBundle.loadString('assets/konten/konten.json')),
    Mushaf.parse(mushaf),
    await Simpanan.buka(),
    await getApplicationDocumentsDirectory(),
  );
  await app.muat();
  runApp(Qiraat(app: app));
}

class Qiraat extends StatelessWidget {
  const Qiraat({super.key, required this.app});
  final App app;

  @override
  Widget build(BuildContext context) => AppScope(
        app: app,
        child: ListenableBuilder(
          listenable: app,
          builder: (context, _) => MaterialApp(
            title: "Qira'at bit Taghonni",
            debugShowCheckedModeBanner: false,
            theme: tema(app.gelap),
            home: const Kerangka(),
          ),
        ),
      );
}

class Kerangka extends StatefulWidget {
  const Kerangka({super.key});
  @override
  State<Kerangka> createState() => _KerangkaState();
}

class _KerangkaState extends State<Kerangka> {
  int _tab = 0, _sub = 0;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: switch (_tab) {
          0 => Beranda(
              keTab: (t, [s = 0]) => setState(() {
                    _tab = t;
                    _sub = s;
                  })),
          1 => DaftarLagu(sub: _sub, pilihSub: (s) => setState(() => _sub = s)),
          2 => const Latihan(),
          3 => const DaftarRekaman(),
          _ => const Profil(),
        },
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Beranda'),
            NavigationDestination(icon: Icon(Icons.music_note_outlined), label: 'Lagu'),
            NavigationDestination(icon: Icon(Icons.fitness_center), label: 'Latihan'),
            NavigationDestination(icon: Icon(Icons.mic_none), label: 'Rekaman'),
            NavigationDestination(icon: Icon(Icons.person_outline), label: 'Profil'),
          ],
        ),
      );
}
