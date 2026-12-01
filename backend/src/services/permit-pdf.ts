import PDFDocument from 'pdfkit';
import { drawText as drawNaskhText } from '@siraj-works/naskh/pdfkit';
import QRCode from 'qrcode';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PassThrough } from 'node:stream';

interface PermitData {
  permitNumber: string;
  issueDate: Date | string;
  startDate: Date | string;
  expiryDate: Date | string;
  qrToken: string;
  iqamaNumber: string;
  employeeName: string;
  nationality: string;
  occupation: string;
  providerName: string;
  providerEstablishmentNo: string;
  beneficiaryName: string;
  beneficiaryEstablishmentNo: string;
  contractSummary?: string;
  workLocations?: string;
}

const COLORS = {
  ink: '#26354a',
  muted: '#5b6570',
  border: '#cfd5db',
  fill: '#eceff1',
  white: '#ffffff',
  warning: '#9b1c1c',
};

type PdfTextAlign = 'left' | 'center' | 'right';

function formatDate(value: Date | string): string {
  if (typeof value === 'string') {
    const match = value.match(/^\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getStatus(startDate: Date | string, expiryDate: Date | string): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  if (today < formatDate(startDate)) return 'لم يبدأ بعد';
  if (today > formatDate(expiryDate)) return 'منتهي';
  return 'ساري';
}

async function loadAsset(filename: string): Promise<Buffer> {
  return readFile(resolve(process.cwd(), 'src/assets/permit-template', filename));
}

function collectPdf(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolveBuffer, reject) => {
    const chunks: Buffer[] = [];
    const sink = new PassThrough();

    sink.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    sink.on('error', reject);
    sink.on('end', () => resolveBuffer(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.pipe(sink);
    doc.end();
  });
}

export async function generatePermitPdf(permit: PermitData): Promise<Buffer> {
  const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');
  const publicUrl = `${baseUrl}/api/public/permits/${encodeURIComponent(permit.qrToken)}`;

  // This font was verified in the standalone Naskh PDF test.
  const [arabicFont, companyLogo,companyLogo1] = await Promise.all([
    loadAsset('fonts/FrutigerLTArabic-45Light.woff'),
    loadAsset('logo-ajeer.png'),
    loadAsset("ministry-logo.png"),
  ]);

  const qrDataUrl = await QRCode.toDataURL(publicUrl, {
    errorCorrectionLevel: 'H',
    margin: 1,
    width: 240,
  });
  const qrImage = Buffer.from(qrDataUrl.split(',')[1] ?? '', 'base64');

  const doc = new PDFDocument({
    size: 'LETTER',
    margins: { top: 30, right: 30, bottom: 30, left: 30 },
    bufferPages: false,
    info: {
      Title: `ajeerhr private record ${permit.permitNumber}`,
      Author: 'ajeerhr',
    },
  });

  doc.registerFont('Arabic', arabicFont);

  const pageWidth = 612;
  const pageHeight = 792;
  const left = 55;
  const right = pageWidth - 55;
  const width = right - left;

  /**
   * Naskh's PDFKit adapter is intentionally single-line.
   * x/y are the alignment anchor (right edge for right alignment,
   * center point for center alignment, left edge for left alignment).
   */
  const drawText = (
  value: unknown,
  x: number,
  y: number,
  w: number,
  size = 10,
  bold = false,
  color: string = COLORS.ink,
  align: PdfTextAlign = 'right',
): number => {
  const text = String(value ?? '—');

  doc.font('Arabic')
    .fontSize(size)
    .fillColor(color);

  // Naskh supports only left and right.
  // Calculate the right anchor manually for centered text.
  const textWidth = Math.min(doc.widthOfString(text), w);

  let anchorX: number;
  let naskhAlign: 'left' | 'right';

  if (align === 'center') {
    anchorX = x + (w + textWidth) / 2;
    naskhAlign = 'right';
  } else if (align === 'left') {
    anchorX = x;
    naskhAlign = 'left';
  } else {
    anchorX = x + w;
    naskhAlign = 'right';
  }

  const offsets = bold
    ? [-0.25, 0, 0.25]
    : [0];

  let paintedWidth = 0;

  for (const offset of offsets) {
    const currentWidth = drawNaskhText(
      doc,
      text,
      anchorX + offset,
      y,
      {
        align: naskhAlign,
      },
    );

    if (paintedWidth === 0) {
      paintedWidth = currentWidth;
    }
  }

  return paintedWidth;

};

  /**
   * Greedy word wrapping for Naskh's single-line renderer.
   * PDFKit's widthOfString is used for line measurement with the
   * registered Arabic font; the actual painting is done by Naskh.
   */
  const wrapText = (value: unknown, maxWidth: number, size: number): string[] => {
    const text = String(value ?? '—').trim();
    if (!text) return ['—'];

    doc.font('Arabic').fontSize(size);

    const output: string[] = [];
    const paragraphs = text.split(/\r?\n/);

    for (const paragraph of paragraphs) {
      const words = paragraph.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        output.push('');
        continue;
      }

      let line = '';

      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;

        if (!line || doc.widthOfString(candidate) <= maxWidth) {
          line = candidate;
        } else {
          output.push(line);
          line = word;
        }
      }

      if (line) output.push(line);
    }

    return output.length ? output : ['—'];
  };

  const drawWrappedText = (
    value: unknown,
    x: number,
    y: number,
    w: number,
    size = 9,
    color: string = COLORS.ink,
    align: PdfTextAlign = 'right',
    lineHeight = size * 1.55,
  ): number => {
    const lines = wrapText(value, w, size);

    lines.forEach((line, index) => {
      drawText(
        line,
        x,
        y + index * lineHeight,
        w,
        size,
        false,
        color,
        align,
      );
    });

    return lines.length * lineHeight;
  };

  const drawCell = (
    x: number,
    y: number,
    w: number,
    h: number,
    value: unknown,
    shaded = false,
    size = 9,
    bold = false,
    align: PdfTextAlign = 'right',
    renderValue = true,
  ): void => {
    doc.save()
      .rect(x, y, w, h)
      .fillAndStroke(shaded ? COLORS.fill : COLORS.white, COLORS.border)
      .restore();

    if (!renderValue) return;

    const paddingX = 5;
    const paddingY = 4;
    const contentWidth = Math.max(8, w - paddingX * 2);
    const lines = wrapText(value, contentWidth, size);
    const lineHeight = size * 1.35;
    const blockHeight = lines.length * lineHeight;
    const startY = y + Math.max(paddingY, (h - blockHeight) / 2);

    lines.forEach((line, index) => {
      drawText(
        line,
        x + paddingX,
        startY + index * lineHeight,
        contentWidth,
        size,
        bold,
        COLORS.ink,
        align,
      );
    });
  };

  const section = (label: string, y: number): number => {
    drawCell(left, y, width, 25, label, true, 10, true, 'center',true);
    return y + 25;
  };

  // Header: business branding and QR verification.
  // This is a private WorkPass record, not a government-issued permit.
  doc.rect(left, 30, width, 92)
    .lineWidth(0.8)
    .strokeColor(COLORS.border)
    .stroke();

  doc.image(qrImage, left + 12, 38, { fit: [64, 64] });

  doc.font('Helvetica-Bold')
    .fontSize(8)
    .fillColor('#111111')
    .text(permit.permitNumber, left + 3, 104, {
      width: 82,
      align: 'center',
    });

    drawText(
    'امسح للتحقق',
    left+27,
    108,
    width - 240,
    6.5,
    true,
    COLORS.ink,
    'left',
  );

  // Header dimensions
const headerTop = 30;
const headerHeight = 92;

// First logo — left position within the logo group
doc.image(companyLogo, right - 180, headerTop + (headerHeight - 42) / 2, {
  fit: [72, 30],
  align: 'right',
  valign: 'center',
});

// Second logo — right position within the logo group
doc.image(companyLogo1, right - 96, headerTop + (headerHeight - 50) / 2, {
  fit: [90, 42],
  align: 'right',
  valign: 'center',
});

    drawText(
      'تصريح أجير - تعاقد أجير',
      left + 100,
      57,
      width - 260,
      17,
      true,
      COLORS.ink,
      'center',
    );


  let y = 163;

  const introHeight = drawWrappedText(
    'نشعركم أنه تم التعاقد من قبلنا كجهة مقدمة للخدمة مع الجهة المستفيدة من الخدمة حسب المعلومات المبينة أدناه، ولذلك تم تسجيل معلومات العقد لتكون بحوزة العامل لإثبات عدم مخالفته لنظام العمل ولتقديمها إلى من يهمه الأمر من الجهات المختصة عند طلبها للتحقق من صحة تواجده في مكان تقديم الخدمة',
    left + 2,
    y-15,
    width - 4,
    9.1,
    COLORS.ink,
    'right',
    14,
  );
  y += introHeight + 8;

  const col: number[] = [
    width * 0.25,
    width * 0.25,
    width * 0.25,
    width * 0.25,
  ];

  const row = (
    items: Array<{
      value: unknown;
      label?: boolean;
      ltr?: boolean;
      span?: number;
    }>,
    minHeight = 24,
  ): void => {
    // Logical first cell begins at the right edge (RTL table).
    let rightEdge = right;

    const layout = items.map((item) => {
      const span = Math.max(1, Math.min(item.span ?? 1, col.length));
      const cellWidth = col.slice(0, span)
        .reduce((total, currentWidth) => total + currentWidth, 0);
      const cellX = rightEdge - cellWidth;
      rightEdge = cellX;

      const fontSize = item.label ? 9 : 9;
      const lineCount = item.ltr
        ? 1
        : wrapText(item.value, Math.max(8, cellWidth - 10), fontSize).length;
      const lineHeight = fontSize * 1.35;

      return {
        item,
        cellX,
        cellWidth,
        fontSize,
        requiredHeight: lineCount * lineHeight + 10,
      };
    });

    const rowHeight = Math.max(
      minHeight,
      ...layout.map((cell) => cell.requiredHeight),
    );

    for (const cell of layout) {
      const { item, cellX, cellWidth, fontSize } = cell;

      drawCell(
        cellX,
        y,
        cellWidth,
        rowHeight,
        item.value,
        !!item.label, // Keep grey background
        fontSize,
        false,        // Normal font weight
        'right',
        !item.ltr,
      );

      if (item.ltr) {
        doc.font('Helvetica')
          .fontSize(8)
          .fillColor(COLORS.ink)
          .text(String(item.value ?? '—'), cellX + 5, y + (rowHeight - 8) / 2, {
            width: cellWidth - 10,
            align: 'right',
            lineBreak: false,
          });
      }
    }

    y += rowHeight;
  };

  y = section('بيانات العامل', y);
  row([
    { value: 'اسم العامل', label: true },
    { value: permit.employeeName },
    { value: 'المهنة', label: true },
    { value: permit.occupation },
  ]);

  row([
    { value: 'رقم الهوية / الإقامة', label: true },
    { value: permit.iqamaNumber, ltr: true },
    { value: 'الجنسية', label: true },
    { value: permit.nationality },
  ]);

  y = section('بيانات مقدم الخدمة', y);
  row([
    { value: 'المنشأة المقدمة للخدمة', label: true },
    { value: permit.providerName },
    { value: 'رقم المنشأة في وزارة الموارد البشرية و التنمية الإجتماعية', label: true },
    { value: permit.providerEstablishmentNo, ltr: true },
  ], 42);

  y = section('بيانات المستفيد من الخدمة', y);
  row([
    { value: 'المنشأة المستفيدة من الخدمة', label: true },
    { value: permit.beneficiaryName },
    { value: 'رقم المنشأة في وزارة الموارد البشرية و التنمية الإجتماعية', label: true },
    { value: permit.beneficiaryEstablishmentNo, ltr: true },
  ], 42);

  y = section('بيانات التصريح', y);
  row([
    { value: 'نبذة عن التعاقد', label: true },
    { value: permit.contractSummary || '—', span: 3 },
  ], 43);

  row([
    { value: 'تاريخ بداية التصريح', label: true },
    { value: formatDate(permit.startDate), ltr: true },
    { value: 'تاريخ نهاية التصريح', label: true },
    { value: formatDate(permit.expiryDate), ltr: true },
  ]);

  row([
    { value: 'مواقع العمل', label: true },
    { value: permit.workLocations || '—', span: 3 },
  ], 43);

  // Issue date and record status.
  const metaHeight = 25;

  y += metaHeight + 13;

  drawText('إقرارات', left, y-35, width, 10, true, COLORS.ink, 'center');
  y += 20;

  const declarations = [
    ' إن العامل حامل هذا التصريح بحمله له يقر ويتعهد بأن البيانات المدونة فيه صحيحة على مسؤوليته الشخصية، وأنه يعمل لدى المنشأة ولحسابها، بموجب رخصة إقامة سارية المفعول. وأتحمل أي تبعات قانونية أو غرامات تترتب على خلاف المذكور أعلاه.',
    ' الالتزام والتقيد بأنظمة العمل والعمال وأي أنظمة و لوائح وقرارات أخرى ذات علاقة.',
    ' أن الموقع الإلكتروني الخاص بأجير أو القائمين عليه عبارة عن وسيط إلكتروني ما بين الباحثين عن العمل وأصحاب الأعمال فقط وبدون أي التزام قانوني أو غيره على القائمين على موقع أجير.',
    ' ً أي تعديل أو كشط في هذا التصريح يجعله لاغيا.',
  ];

  for (const declaration of declarations) {
    const declarationHeight = drawWrappedText(
      `• ${declaration}`,
      left + 4,
      y-35,
      width - 8,
      9.1,
      COLORS.ink,
      'right',
      12,
    );
    y += declarationHeight + 4;
  }

  // Footer. Keep it below declarations with a safe page-bottom margin.
  const footerY = Math.min(Math.max(y + 38, 700), pageHeight - 48);

  drawText(
    'للتحقق من صحة هذا التصريح وسريان مفعوله بإمكانك زيارة موقع أجير (https://ajeerhr.com)',
    left,
    footerY,
    width,
    9,
    false,
    COLORS.muted,
    'center',
  );

  drawText(
    '* خدمة معتمدة من وزارة الموارد البشرية والتنمية الإجتماعية *',
    left,
    footerY+14,
    width,
    9,
    false,
    COLORS.muted,
    'center',
  );


  return collectPdf(doc);
}
