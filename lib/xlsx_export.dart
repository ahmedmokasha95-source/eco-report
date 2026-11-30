part of 'main.dart';

// ─────────── تصدير Excel (xlsx) بنفس شكل شيت المخالفات البيئية ───────────

class _XImg {
  final Uint8List bytes;
  final int w;
  final int h;
  const _XImg(this.bytes, this.w, this.h);
}

/// بيصغّر الصورة (على thread تاني) عشان الملف ميبقاش تقيل.
Map<String, Object>? _shrinkJpg(String path) {
  try {
    final raw = File(path).readAsBytesSync();
    final im = imglib.decodeImage(raw);
    if (im == null) return null;
    final small = im.width > 480 ? imglib.copyResize(im, width: 480) : im;
    final out = imglib.encodeJpg(small, quality: 82);
    return {'b': Uint8List.fromList(out), 'w': small.width, 'h': small.height};
  } catch (_) {
    return null;
  }
}

Future<_XImg?> _xLoad(String? path) async {
  if (path == null) return null;
  final m = await compute(_shrinkJpg, path);
  if (m == null) return null;
  return _XImg(m['b'] as Uint8List, m['w'] as int, m['h'] as int);
}

String _xEsc(String s) {
  final b = StringBuffer();
  for (final c in s.runes) {
    if (c == 9 || c == 10 || c == 13 || (c >= 32 && c != 0xFFFE && c != 0xFFFF)) {
      switch (c) {
        case 38:
          b.write('&amp;');
        case 60:
          b.write('&lt;');
        case 62:
          b.write('&gt;');
        case 34:
          b.write('&quot;');
        default:
          b.writeCharCode(c);
      }
    }
  }
  return b.toString();
}

String _xCol(int i) {
  var s = '';
  var n = i + 1;
  while (n > 0) {
    final r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = (n - 1) ~/ 26;
  }
  return s;
}

String _xStr(int col, int row, String v, int style) =>
    '<c r="${_xCol(col)}$row" s="$style" t="inlineStr"><is><t xml:space="preserve">${_xEsc(v)}</t></is></c>';

String _xNum(int col, int row, num v, int style) =>
    '<c r="${_xCol(col)}$row" s="$style"><v>$v</v></c>';

int _xSerial(DateTime d) =>
    DateTime.utc(d.year, d.month, d.day).difference(DateTime.utc(1899, 12, 30)).inDays;

Future<File> buildXlsx(List<Report> list) async {
  // الأعمدة الأولى بنفس ترتيب الشيت، وبعدها الأعمدة الإضافية.
  const headers = [
    'no.',
    'date',
    'location',
    'description',
    'type',
    'responsibility',
    'pictures',
    'status',
    'severity',
    'impacts',
    'reported by',
    'corrective action',
    'due date',
    'closed date',
    'pictures after closing',
    'latitude',
    'longitude',
    'map link',
  ];
  const widths = [
    5.1, 21.66, 21.66, 22.73, 19.23, 20.85, 25.83, 24.48, //
    14.0, 22.0, 20.0, 28.0, 16.0, 16.0, 25.83, 14.0, 14.0, 34.0,
  ];
  const picBefore = 6;
  const picAfter = 14;
  final sorted = [...list]..sort((a, b) => a.no.compareTo(b.no));

  final media = <_XImg>[];
  // كل صورة: (صف، عمود، رقم الميديا)
  final placed = <List<int>>[];
  final rows = StringBuffer();

  // الهيدر
  rows.write('<row r="1" ht="18.75" customHeight="1">');
  for (var c = 0; c < headers.length; c++) {
    rows.write(_xStr(c, 1, headers[c], 1));
  }
  rows.write('</row>');

  for (var i = 0; i < sorted.length; i++) {
    final r = sorted[i];
    final rn = i + 2;
    final b = await _xLoad(r.imagePath);
    final a = await _xLoad(r.closedImagePath);
    if (b != null) {
      media.add(b);
      placed.add([rn, picBefore, media.length]);
    }
    if (a != null) {
      media.add(a);
      placed.add([rn, picAfter, media.length]);
    }
    final cells = StringBuffer();
    cells.write(r.no == 0 ? _xStr(0, rn, '', 2) : _xNum(0, rn, r.no, 2));
    cells.write(_xNum(1, rn, _xSerial(r.createdAt), 3));
    cells.write(_xStr(2, rn, r.location.trim(), 2));
    cells.write(_xStr(3, rn, r.description.trim(), 2));
    cells.write(_xStr(4, rn, r.type.trim(), 2));
    cells.write(_xStr(5, rn, r.responsibility.trim(), 2));
    cells.write(_xStr(6, rn, '', 2));
    cells.write(_xStr(7, rn, r.status, 2));
    cells.write(_xStr(8, rn, r.severity, 2));
    cells.write(_xStr(9, rn, r.impacts.join(' / '), 2));
    cells.write(_xStr(10, rn, r.reporter, 2));
    cells.write(_xStr(11, rn, r.correctiveAction, 2));
    cells.write(r.dueDate == null
        ? _xStr(12, rn, '', 2)
        : _xNum(12, rn, _xSerial(r.dueDate!), 3));
    cells.write(r.closedAt == null
        ? _xStr(13, rn, '', 2)
        : _xNum(13, rn, _xSerial(r.closedAt!), 3));
    cells.write(_xStr(14, rn, '', 2));
    cells.write(_xStr(15, rn, r.lat?.toStringAsFixed(6) ?? '', 2));
    cells.write(_xStr(16, rn, r.lng?.toStringAsFixed(6) ?? '', 2));
    cells.write(_xStr(17, rn, r.hasLocation ? mapsLink(r) : '', 2));
    rows.write('<row r="$rn" ht="150" customHeight="1">$cells</row>');
  }

  final last = sorted.length + 1;
  final colsXml = StringBuffer('<cols>');
  for (var c = 0; c < widths.length; c++) {
    colsXml.write(
        '<col min="${c + 1}" max="${c + 1}" width="${widths[c]}" customWidth="1"/>');
  }
  colsXml.write('</cols>');

  const cf =
      '<conditionalFormatting sqref="H2:H1048576">'
      '<cfRule type="containsText" dxfId="0" priority="1" operator="containsText" text="Closed"><formula>NOT(ISERROR(SEARCH("Closed",H2)))</formula></cfRule>'
      '<cfRule type="containsText" dxfId="1" priority="2" operator="containsText" text="Open"><formula>NOT(ISERROR(SEARCH("Open",H2)))</formula></cfRule>'
      '<cfRule type="containsText" dxfId="2" priority="3" operator="containsText" text="In progress"><formula>NOT(ISERROR(SEARCH("In progress",H2)))</formula></cfRule>'
      '</conditionalFormatting>';

  final sheet1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      '<dimension ref="A1:${_xCol(headers.length - 1)}$last"/>'
      '<sheetViews><sheetView workbookViewId="0" zoomScale="90" zoomScaleNormal="90"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      '<sheetFormatPr defaultRowHeight="15"/>$colsXml<sheetData>$rows</sheetData>$cf'
      '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>'
      '${media.isEmpty ? '' : '<drawing r:id="rId1"/>'}</worksheet>';

  // الملخص: عدد البلاغات لكل مسؤول حسب الحالة (زي الشيت التاني)
  final byResp = <String, Map<String, int>>{};
  for (final r in sorted) {
    final k = r.responsibility.trim().isEmpty ? '-' : r.responsibility.trim();
    final m = byResp.putIfAbsent(k, () => {});
    m[r.status] = (m[r.status] ?? 0) + 1;
  }
  const sts = ['Closed', 'Open', 'In progress'];
  final s2 = StringBuffer();
  s2.write('<row r="1">');
  const h2 = ['responsibility', 'Closed', 'Open', 'In progress', 'Grand Total'];
  for (var c = 0; c < h2.length; c++) {
    s2.write(_xStr(c, 1, h2[c], 1));
  }
  s2.write('</row>');
  var rr = 2;
  final tot = <String, int>{};
  for (final e in byResp.entries) {
    s2.write('<row r="$rr">');
    s2.write(_xStr(0, rr, e.key, 2));
    var sum = 0;
    for (var c = 0; c < 3; c++) {
      final v = e.value[sts[c]] ?? 0;
      sum += v;
      tot[sts[c]] = (tot[sts[c]] ?? 0) + v;
      s2.write(v == 0 ? _xStr(c + 1, rr, '', 2) : _xNum(c + 1, rr, v, 2));
    }
    s2.write(_xNum(4, rr, sum, 2));
    s2.write('</row>');
    rr++;
  }
  s2.write('<row r="$rr">');
  s2.write(_xStr(0, rr, 'Grand Total', 2));
  var all = 0;
  for (var c = 0; c < 3; c++) {
    final v = tot[sts[c]] ?? 0;
    all += v;
    s2.write(_xNum(c + 1, rr, v, 2));
  }
  s2.write(_xNum(4, rr, all, 2));
  s2.write('</row>');
  final sheet2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      '<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>'
      '<cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="5" width="16" customWidth="1"/></cols>'
      '<sheetData>$s2</sheetData></worksheet>';

  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'
      '<font><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>'
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
      '<fill><patternFill patternType="solid"><fgColor rgb="FF548235"/><bgColor indexed="64"/></patternFill></fill></fills>'
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      '<cellXfs count="4">'
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      '</cellXfs>'
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      '<dxfs count="3">'
      '<dxf><font><color rgb="FF006100"/></font><fill><patternFill><bgColor rgb="FFC6EFCE"/></patternFill></fill></dxf>'
      '<dxf><font><color rgb="FF9C0006"/></font><fill><patternFill><bgColor rgb="FFFFC7CE"/></patternFill></fill></dxf>'
      '<dxf><font><color rgb="FF9C5700"/></font><fill><patternFill><bgColor rgb="FFFFEB9C"/></patternFill></fill></dxf>'
      '</dxfs></styleSheet>';

  // الرسم (الصور)
  const emuPerPx = 9525;
  const boxW = 175 * emuPerPx; // عرض عمود الصور تقريباً
  const boxH = 192 * emuPerPx; // ارتفاع الصف 150pt
  final drawing = StringBuffer(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">');
  final drel = StringBuffer(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">');
  for (var k = 0; k < placed.length; k++) {
    final row = placed[k][0];
    final col = placed[k][1];
    final m = placed[k][2];
    final im = media[m - 1];
    final sc = min(boxW / im.w, (boxH - 6 * emuPerPx) / im.h);
    final cx = (im.w * sc).round();
    final cy = (im.h * sc).round();
    final offX = ((boxW - cx) / 2).round().clamp(0, boxW);
    drawing.write(
        '<xdr:oneCellAnchor><xdr:from><xdr:col>$col</xdr:col><xdr:colOff>$offX</xdr:colOff><xdr:row>${row - 1}</xdr:row><xdr:rowOff>${3 * emuPerPx}</xdr:rowOff></xdr:from>'
        '<xdr:ext cx="$cx" cy="$cy"/>'
        '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Picture ${k + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'
        '<xdr:blipFill><a:blip r:embed="rId${k + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
        '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="$cx" cy="$cy"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>');
    drel.write(
        '<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image$m.jpg"/>');
  }
  drawing.write('</xdr:wsDr>');
  drel.write('</Relationships>');

  const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets></workbook>';
  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      '</Relationships>';
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      '</Relationships>';
  final ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      '<Default Extension="xml" ContentType="application/xml"/>'
      '<Default Extension="jpg" ContentType="image/jpeg"/>'
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      '${media.isEmpty ? '' : '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'}'
      '</Types>';
  const sheetRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>'
      '</Relationships>';

  final archive = zip.Archive();
  void add(String name, List<int> data) =>
      archive.addFile(zip.ArchiveFile(name, data.length, data));
  add('[Content_Types].xml', utf8.encode(ct));
  add('_rels/.rels', utf8.encode(rootRels));
  add('xl/workbook.xml', utf8.encode(wb));
  add('xl/_rels/workbook.xml.rels', utf8.encode(wbRels));
  add('xl/styles.xml', utf8.encode(styles));
  add('xl/worksheets/sheet1.xml', utf8.encode(sheet1));
  add('xl/worksheets/sheet2.xml', utf8.encode(sheet2));
  if (media.isNotEmpty) {
    add('xl/worksheets/_rels/sheet1.xml.rels', utf8.encode(sheetRels));
    add('xl/drawings/drawing1.xml', utf8.encode(drawing.toString()));
    add('xl/drawings/_rels/drawing1.xml.rels', utf8.encode(drel.toString()));
    for (var m = 0; m < media.length; m++) {
      add('xl/media/image${m + 1}.jpg', media[m].bytes);
    }
  }
  final data = zip.ZipEncoder().encode(archive)!;
  final dir = await getTemporaryDirectory();
  final file = File(
      '${dir.path}/environmental_violations_${DateTime.now().millisecondsSinceEpoch}.xlsx');
  await file.writeAsBytes(data);
  return file;
}

Future<void> exportXlsx(BuildContext context, List<Report> list) async {
  if (list.isEmpty) {
    snack(context, tr('مفيش بلاغات للتصدير'));
    return;
  }
  final messenger = ScaffoldMessenger.of(context);
  messenger.showSnackBar(SnackBar(content: Text(tr('بجهّز ملف Excel...'))));
  try {
    final f = await buildXlsx(list);
    messenger.hideCurrentSnackBar();
    await Share.shareXFiles(
      [
        XFile(f.path,
            mimeType:
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      ],
      text: 'سجل المخالفات البيئية',
    );
  } catch (_) {
    messenger.showSnackBar(
        SnackBar(content: Text(tr('تعذّر إنشاء الملف، جرّب تاني'))));
  }
}
