import pdf from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
pdf.addVirtualFileSystem(fonts);
export function downloadReport(type, subtitle, cols, rows) {
  const body = [
    cols.map((text) => ({ text, color: 'white', bold: true, fillColor: '#2456aa', margin: [2, 5] })),
    ...rows.map((r, i) =>
      cols.map((k) => ({
        text: String(r[k] ?? '—'),
        fillColor: i % 2 ? '#f0f5fc' : '#ffffff',
        margin: [2, 4],
      })),
    ),
  ];
  pdf
    .createPdf({
      pageSize: 'A4',
      pageOrientation: 'landscape',
      pageMargins: [32, 42, 32, 44],
      defaultStyle: { fontSize: 9, color: '#182742' },
      footer: (page, count) => ({
        text:
          'SmartCare   /   Training data only                                     ' +
          page +
          ' of ' +
          count,
        margin: [32, 10],
        color: '#61758d',
      }),
      content: [
        { text: 'SmartCare   /   ' + type, fontSize: 19, bold: true },
        { text: subtitle, margin: [0, 6, 0, 16], color: '#637795' },
        { layout: 'noBorders', table: { headerRows: 1, widths: cols.map(() => '*'), body } },
      ],
    })
    .download('SmartCare-' + type + '.pdf');
}
