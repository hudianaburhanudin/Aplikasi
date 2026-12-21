import 'package:material_ui/material_ui.dart';
import 'package:record/record.dart';

/// Tombol rekam. Izin mikrofon baru diminta saat tombol ditekan.
class TombolRekam extends StatefulWidget {
  const TombolRekam({super.key, required this.pathBaru, required this.selesai});
  final String Function() pathBaru;
  final Future<void> Function(String path) selesai;

  @override
  State<TombolRekam> createState() => _TombolRekamState();
}

class _TombolRekamState extends State<TombolRekam> {
  AudioRecorder? _r;
  bool _merekam = false, _sibuk = false;

  Future<void> _tekan() async {
    if (_sibuk) return;
    _sibuk = true;
    final pesan = ScaffoldMessenger.of(context);
    try {
      final r = _r ??= AudioRecorder();
      if (_merekam) {
        final path = await r.stop();
        if (mounted) setState(() => _merekam = false);
        if (path != null) await widget.selesai(path);
      } else if (await r.hasPermission()) {
        await r.start(const RecordConfig(encoder: AudioEncoder.wav, sampleRate: 16000, numChannels: 1),
            path: widget.pathBaru());
        if (mounted) setState(() => _merekam = true);
      } else {
        pesan.showSnackBar(const SnackBar(content: Text('Izin mikrofon diperlukan untuk merekam.')));
      }
    } finally {
      _sibuk = false;
    }
  }

  @override
  void dispose() {
    _r?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(children: [
        IconButton.filled(
          tooltip: _merekam ? 'Berhenti merekam' : 'Mulai rekam',
          iconSize: 34,
          style: _merekam ? IconButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error) : null,
          onPressed: _tekan,
          icon: Icon(_merekam ? Icons.stop : Icons.mic),
        ),
        const SizedBox(width: 12),
        Expanded(child: Text(_merekam ? 'Sedang merekam…' : 'Tekan untuk merekam suara Anda.')),
      ]);
}
