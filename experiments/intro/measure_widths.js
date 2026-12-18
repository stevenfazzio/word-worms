// osascript -l JavaScript measure_widths.js vocab.json out.json : text widths as macOS sets them, 17px Iowan
ObjC.import('AppKit');
function run(a) {
  const read = (p) => $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js;
  const vocab = JSON.parse(read(a[0]));
  const font = $.NSFont.fontWithNameSize('IowanOldStyle-Roman', 17);
  const attrs = $.NSDictionary.dictionaryWithObjectForKey(font, $.NSFontAttributeName);
  const w = vocab.map((s) => Math.round($(s).sizeWithAttributes(attrs).width * 100) / 100);
  $(JSON.stringify(w)).writeToFileAtomicallyEncodingError(a[1], true, 4, null);
  return font.fontName.js + ' ' + w.length;
}
