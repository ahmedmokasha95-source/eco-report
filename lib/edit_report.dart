part of 'main.dart';

// ═════════════════════════ تعديل البلاغ ═════════════════════════

class EditReportScreen extends StatefulWidget {
  final Report report;
  const EditReportScreen({super.key, required this.report});

  @override
  State<EditReportScreen> createState() => _EditReportScreenState();
}

class _EditReportScreenState extends State<EditReportScreen> {
  late final Report _o = widget.report;
  late final TextEditingController _desc =
      TextEditingController(text: _o.description);
  late final TextEditingController _reporter =
      TextEditingController(text: _o.reporter);
  late final TextEditingController _action =
      TextEditingController(text: _o.correctiveAction);

  XFile? _newBefore;
  XFile? _newAfter;
  bool _removeAfter = false;
  late DateTime _date = _o.createdAt;
  late String? _location = _o.location.isEmpty ? null : _o.location;
  late String? _type = _o.type.isEmpty ? null : _o.type;
  late String? _resp = _o.responsibility.isEmpty ? null : _o.responsibility;
  late String _severity = _o.severity;
  late final Set<String> _impacts = {..._o.impacts};
  late DateTime? _due = _o.dueDate;
  late double? _lat = _o.lat;
  late double? _lng = _o.lng;
  bool _locating = false;
  bool _saving = false;

  @override
  void dispose() {
    _desc.dispose();
    _reporter.dispose();
    _action.dispose();
    super.dispose();
  }

  Future<void> _pickBefore() async {
    final img = await pickPhoto(context);
    if (img != null && mounted) setState(() => _newBefore = img);
  }

  Future<void> _pickAfter() async {
    final img = await pickPhoto(context);
    if (img != null && mounted) {
      setState(() {
        _newAfter = img;
        _removeAfter = false;
      });
    }
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _date.isAfter(now) ? now : _date,
      firstDate: DateTime(2020),
      lastDate: now,
    );
    if (d != null) setState(() => _date = d);
  }

  Future<void> _pickDue() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _due ?? now.add(const Duration(days: 7)),
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 3),
    );
    if (d != null) setState(() => _due = d);
  }

  Future<void> _useCurrentLocation() async {
    setState(() => _locating = true);
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw tr('شغّل الـ GPS من إعدادات الموبايل');
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        throw tr('مفيش صلاحية للوصول للموقع');
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings:
            const LocationSettings(accuracy: LocationAccuracy.high),
      ).timeout(const Duration(seconds: 20));
      if (mounted) {
        setState(() {
          _lat = pos.latitude;
          _lng = pos.longitude;
        });
      }
    } catch (e) {
      if (mounted) {
        snack(context, e is String ? e : tr('مقدرناش نحدد الموقع، جرّب تاني'));
      }
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _save() async {
    if (_location == null) {
      snack(context, tr('اختار المكان'));
      return;
    }
    if (_type == null) {
      snack(context, tr('اختار نوع المخالفة'));
      return;
    }
    setState(() => _saving = true);
    try {
      final c = _o.copy();
      final now = DateTime.now();
      c.createdAt = DateTime(_date.year, _date.month, _date.day,
          _o.createdAt.hour, _o.createdAt.minute);
      c.location = _location!;
      c.type = _type!;
      c.responsibility = _resp ?? '';
      c.severity = _severity;
      c.description = _desc.text.trim();
      c.impacts = _impacts.toList();
      c.reporter = _reporter.text.trim();
      c.correctiveAction = _action.text.trim();
      c.dueDate = _due;
      c.lat = _lat;
      c.lng = _lng;
      if (_newBefore != null) {
        c.imagePath = await ReportStore.copyImage(_newBefore!);
        c.imageUrl = null; // يتبعت للسيرفر في المزامنة
      }
      if (_newAfter != null) {
        c.closedImagePath = await ReportStore.copyImage(_newAfter!);
        c.closedImageUrl = null;
      } else if (_removeAfter) {
        c.closedImagePath = null;
        c.closedImageUrl = null;
      }
      c.dirty = true;
      c.updatedAt = now;
      if (!mounted) return;
      Navigator.pop(context, c);
    } catch (_) {
      if (mounted) {
        setState(() => _saving = false);
        snack(context, tr('حصل خطأ أثناء الحفظ، جرّب تاني'));
      }
    }
  }

  Widget _photoBox(Widget child, {VoidCallback? onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 200,
        width: double.infinity,
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
              color: Theme.of(context).colorScheme.primary.withAlpha(110),
              width: 2),
        ),
        clipBehavior: Clip.antiAlias,
        child: child,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasAfter = !_removeAfter &&
        (_newAfter != null || _o.closedImagePath != null);
    return Scaffold(
      appBar: AppBar(title: Text(trf('تعديل بلاغ {0}', [noText(_o)]))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(tr('صورة المخالفة'),
              style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          _photoBox(
            _newBefore != null
                ? Image.file(File(_newBefore!.path), fit: BoxFit.cover)
                : _Photo(_o.imagePath),
            onTap: _pickBefore,
          ),
          const SizedBox(height: 6),
          OutlinedButton.icon(
            onPressed: _pickBefore,
            icon: const Icon(Icons.photo_camera),
            label: Text(tr('تغيير الصورة')),
          ),
          if (hasAfter || _o.status == 'Closed') ...[
            const SizedBox(height: 14),
            Text(tr('بعد المعالجة'),
                style: const TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 6),
            if (hasAfter)
              _photoBox(
                _newAfter != null
                    ? Image.file(File(_newAfter!.path), fit: BoxFit.cover)
                    : _Photo(_o.closedImagePath!),
                onTap: _pickAfter,
              ),
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _pickAfter,
                    icon: const Icon(Icons.add_a_photo),
                    label: Text(hasAfter
                        ? tr('تغيير صورة بعد المعالجة')
                        : tr('إضافة صورة بعد المعالجة')),
                  ),
                ),
                if (hasAfter) ...[
                  const SizedBox(width: 8),
                  IconButton(
                    tooltip: tr('حذف الصورة'),
                    icon: const Icon(Icons.delete_outline, color: Colors.red),
                    onPressed: () => setState(() {
                      _newAfter = null;
                      _removeAfter = true;
                    }),
                  ),
                ],
              ],
            ),
          ],
          const SizedBox(height: 16),
          FieldBox(
            label: tr('تاريخ الرصد'),
            icon: Icons.event,
            text: fmtDate(_date),
            onTap: _pickDate,
            trailing: const Icon(Icons.edit_calendar),
          ),
          const SizedBox(height: 12),
          PickerField(
            label: tr('المكان *'),
            icon: Icons.place,
            kind: 'location',
            value: _location,
            onChanged: (v) => setState(() => _location = v),
          ),
          const SizedBox(height: 12),
          PickerField(
            label: tr('نوع المخالفة *'),
            icon: Icons.category,
            kind: 'type',
            value: _type,
            onChanged: (v) => setState(() => _type = v),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _desc,
            maxLines: 3,
            decoration: deco(tr('الوصف'), icon: Icons.notes),
          ),
          const SizedBox(height: 12),
          PickerField(
            label: tr('الجهة المسؤولة'),
            icon: Icons.engineering,
            kind: 'resp',
            value: _resp,
            clearLabel: tr('بدون تحديد'),
            onChanged: (v) => setState(() => _resp = v),
          ),
          const SizedBox(height: 14),
          Text(tr('درجة الخطورة'),
              style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            children: [
              for (final s in kSeverities)
                ChoiceChip(
                  label: Text(s.text),
                  selected: _severity == s.en,
                  selectedColor: severityColor(s.en).withAlpha(70),
                  onSelected: (_) => setState(() => _severity = s.en),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: _locating
                  ? const SizedBox(
                      width: 24,
                      height: 24,
                      child: CircularProgressIndicator(strokeWidth: 2))
                  : Icon(
                      _lat != null ? Icons.location_on : Icons.location_off,
                      color: _lat != null ? Colors.green : Colors.red),
              title: Text(_lat != null
                  ? tr('الموقع (GPS)')
                  : tr('الموقع غير محدد')),
              subtitle: _lat != null
                  ? Text(
                      '${_lat!.toStringAsFixed(5)}, ${_lng!.toStringAsFixed(5)}')
                  : null,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  IconButton(
                    tooltip: tr('استخدم موقعي الحالي'),
                    icon: const Icon(Icons.my_location),
                    onPressed: _locating ? null : _useCurrentLocation,
                  ),
                  if (_lat != null)
                    IconButton(
                      tooltip: tr('مسح الموقع'),
                      icon: const Icon(Icons.clear),
                      onPressed: () => setState(() {
                        _lat = null;
                        _lng = null;
                      }),
                    ),
                ],
              ),
            ),
          ),
          Card(
            child: ExpansionTile(
              leading: const Icon(Icons.tune),
              initiallyExpanded: true,
              title: Text(tr('تفاصيل إضافية (اختياري)')),
              childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
              children: [
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Text(tr('التأثير البيئي'),
                      style: const TextStyle(fontWeight: FontWeight.bold)),
                ),
                const SizedBox(height: 6),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Wrap(
                    spacing: 8,
                    children: [
                      for (final i in kImpacts)
                        FilterChip(
                          label: Text(i.text),
                          selected: _impacts.contains(i.en),
                          onSelected: (v) => setState(() {
                            if (v) {
                              _impacts.add(i.en);
                            } else {
                              _impacts.remove(i.en);
                            }
                          }),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _reporter,
                  decoration: deco(tr('اسم المبلّغ'), icon: Icons.person),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _action,
                  maxLines: 2,
                  decoration: deco(tr('الإجراء التصحيحي المقترح'),
                      icon: Icons.build_circle_outlined),
                ),
                const SizedBox(height: 12),
                FieldBox(
                  label: tr('تاريخ الاستحقاق للمعالجة'),
                  icon: Icons.alarm,
                  text: _due == null ? null : fmtDate(_due!),
                  onTap: _pickDue,
                  trailing: _due == null
                      ? const Icon(Icons.edit_calendar)
                      : IconButton(
                          icon: const Icon(Icons.clear),
                          onPressed: () => setState(() => _due = null),
                        ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: _saving ? null : _save,
            icon: _saving
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.check),
            label: Text(tr('حفظ التعديل')),
            style:
                FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          ),
        ],
      ),
    );
  }
}
