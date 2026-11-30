
import puppeteer from 'puppeteer';
import QRCode from 'qrcode';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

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

  // Optional until added to the registration form and database.
  contractSummary?: string;
  workLocations?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };

    return entities[char] ?? char;
  });
}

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

function getStatus(
  startDate: Date | string,
  expiryDate: Date | string
): string {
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

async function loadFontAsBase64(filename: string): Promise<string> {
  const fontPath = resolve(
    process.cwd(),
    'src/assets/permit-template/fonts',
    filename
  );

  const font = await readFile(fontPath);
  return font.toString('base64');
}

async function loadImageAsDataUri(filename: string): Promise<string> {
  const imagePath = resolve(
    process.cwd(),
    'src/assets/permit-template',
    filename
  );
   const image = await readFile(imagePath);

  return `data:image/png;base64,${image.toString('base64')}`;
}

export async function generatePermitPdf(
  permit: PermitData
): Promise<Buffer> {
  const baseUrl = (
    process.env.APP_BASE_URL || 'http://localhost:5000'
  ).replace(/\/+$/, '');

  const publicUrl =
    `${baseUrl}/api/public/permits/${encodeURIComponent(permit.qrToken)}`;

  const status = getStatus(
    permit.startDate,
    permit.expiryDate
  );

  const [fontRegular, fontMedium, fontBold] = await Promise.all([
    loadFontAsBase64('tajawal-arabic-400-normal.woff2'),
    loadFontAsBase64('tajawal-arabic-500-normal.woff2'),
    loadFontAsBase64('tajawal-arabic-700-normal.woff2'),
  ]);


  const workPassLogo = await loadImageAsDataUri('ministry-logo.png');

  const workPassLogo1 = await loadImageAsDataUri('logo-ajeer.png');

  const qr1 = await QRCode.toDataURL(publicUrl, {
    errorCorrectionLevel: 'H',
    margin: 1,
    width: 240,
  });

  const html = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">

    <head>
      <meta charset="UTF-8">

      <style>
        /* ==========================================
           FONTS
        ========================================== */

        @font-face {
          font-family: 'Tajawal';
          src: url(data:font/woff2;base64,${fontRegular}) format('woff2');
          font-weight: 400;
        }

        @font-face {
          font-family: 'Tajawal';
          src: url(data:font/woff2;base64,${fontMedium}) format('woff2');
          font-weight: 500;
        }

        @font-face {
          font-family: 'Tajawal';
          src: url(data:font/woff2;base64,${fontBold}) format('woff2');
          font-weight: 700;
        }

        /* ==========================================
           PAGE
        ========================================== */

        @page {
          size: Letter;
          margin: 8mm;
        }

        * {
          box-sizing: border-box;
        }

        html,
        body {
          margin: 0;
          padding: 0;
        }

        body {
          direction: rtl;
          color: #26354a;
          background: #ffffff;
          font-family: 'Tajawal', sans-serif;
          font-size: 11px;
          line-height: 1.5;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .document {
            width: 100%;
            min-height: 263.4mm;
            display: flex;
            flex-direction: column;
            padding: 10px 40px;
            background: #ffffff;
            box-sizing: border-box;
            }

        /* ==========================================
           HEADER
        ========================================== */

        .header {
          direction: ltr;
          display: grid;
          grid-template-columns: 90px minmax(0, 1fr) 180px;
          align-items: center;
          width: 100%;
          min-height: 104px;
          padding: 8px 12px;
          border: 1px solid #d6dce0;
          background: #ffffff;
          gap: 12px;
          page-break-inside: avoid;
        }

        .qr-header {
          direction: ltr;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
        }

        .qr-header img {
          display: block;
          width: 70px;
          height: 70px;
          object-fit: contain;
        }

        .qr-caption {
          direction: ltr;
          font-family: Arial, sans-serif;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.5px;
          margin-top: 3px;
          color: #111111;
        }

        .heading {
          direction: rtl;
          display: flex;
          justify-content: center;
          align-items: center;
          text-align: center;
        }

        .heading h1 {
          font-family: 'Tajawal', sans-serif;
          font-size: 16px;
          font-weight: 700;
          color: #111111;
          line-height: 1.5;
          margin: 0;
        }

         .brand-area {
        direction: ltr;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        min-width: 0;
        }

        .brand-logo {
        display: block;
        width: 160px;
        max-height: 70px;
        object-fit: contain;
        margin:0px;
        padding:15px;
        object-position: right center;
        }

        /* ==========================================
           INTRODUCTION
        ========================================== */

        .intro {
          direction: rtl;
          text-align: justify;
          font-family: 'Tajawal', sans-serif;
          font-size: 12px;
          font-weight: 400;
          line-height: 1.75;
          color: #333333;
          margin: 12px 1px 15px;
          padding: 0;
        }

        /* ==========================================
           CONTINUOUS ORIGINAL-STYLE TABLE GRID
        ========================================== */

        .permit-grid {
          width: 100%;
          direction: rtl;
          table-layout: fixed;
          border-collapse: collapse;
          border-spacing: 0;
          margin: 0;
          padding: 0;
          background: #ffffff;
        }

        .permit-grid col {
          width: 25%;
        }

        .permit-grid td {
          border: 1px solid #cfd5db;
          padding: 6px 8px;
          height: 32px;
          vertical-align: middle;
          font-family: 'Tajawal', sans-serif;
          font-size: 11px;
          line-height: 1.35;
          overflow-wrap: anywhere;
          text-align: right;
          color: #26354a;
        }

        /* Full-width section heading rows */

        .permit-grid tr.section-heading td {
          height: 30px;
          padding: 7px 6px;
          text-align: center;
          vertical-align: middle;
          font-size: 12px;
          font-weight: 700;
          color: #111111;
          background: #eceff1;
        }

        /* Field labels */

        .permit-grid td.label {
          background: #eceff1;
          //font-weight: 700;
          text-align: right;
        }

        /* Field values */

        .permit-grid td.value {
          background: #ffffff;
          font-weight: 400;
          text-align: right;
        }

        /* Numbers and dates */

        .permit-grid td.ltr {
          direction: ltr;
          unicode-bidi: embed;
          text-align: right;
          font-family: Arial, sans-serif;
          font-size: 10.5px;
        }

        /* Contract description and workplace rows */

        .permit-grid td.description {
          line-height: 1.45;
          padding: 7px 9px;
          vertical-align: middle;
        }

        /* ==========================================
           WORKPASS ISSUE DATE AND STATUS
        ========================================== */

        .record-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          border: 1px solid #cfd5db;
          border-top: 0;
          padding: 6px 8px;
          font-size: 10px;
          line-height: 1.4;
        }

        .record-meta strong {
          font-weight: 700;
        }

        /* ==========================================
           DECLARATIONS
        ========================================== */

        .declarations-section {
          margin-top: 12px;
          page-break-inside: avoid;
        }

        .declarations-heading {
          text-align: center;
          font-size: 12px;
          font-weight: 700;
          color: #222222;
          margin: 0 0 8px;
          padding: 0;
        }

        .declarations-intro {
          font-size: 12px;
          font-weight: 700;
          line-height: 1.7;
          margin: 0 0 8px;
          text-align: right;
        }

        .declarations-list {
          margin: 0;
          padding-right: 18px;
          padding-left: 0;
          font-size: 12px;
          line-height: 1.75;
        }

        .declarations-list li {
          margin: 0 0 3px;
          padding-right: 1px;
        }

        /* ==========================================
           FOOTER
        ========================================== */

        .footer {
            width: 100%;
            margin-top: auto;
            text-align: center;
            padding-top: 8px;
            font-size: 13px;
            line-height: 1.65;
            color: #555555;
            flex-shrink: 0;
            page-break-inside: avoid;
            }

        .footer strong {
          display: block;
          font-weight: 700;
          color: #263342;
        }
        .qrcod{
        font-size:9px;
        margin:0px;
        padding:0px;
        }

      </style>
    </head>

    <body>

      <main class="document">

        <!-- HEADER -->

        <header class="header">

          <div class="qr-header">
            <img
              src="${qr1}"
              alt="WorkPass public record QR"
            />

            <div class="qr-caption">
              ${escapeHtml(permit.permitNumber)}
            </div>
            <p class="qrcod">امسح للتحقق</p>
          </div>

          <div class="heading">
            <h1>تصريح أجير – تعاقد أجير</h1>
          </div>

          <div class="brand-area">
            <img
                class="brand-logo"
                src="${workPassLogo1}"
                alt="WorkPass Logo"
            />

            <img
                class="brand-logo"
                src="${workPassLogo}"
                alt="WorkPass Logo"
            />
            </div>

        </header>

        <!-- INTRODUCTION -->

        <div class="intro">
        نشعركم أنه تم التعاقد من قبلنا كجهة مقدمة للخدمة مع الجهة المستفيدة من الخدمة حسب المعلومات المبينة أدناه، ولذلك تم تسجيل
معلومات العقد لتكون بحوزة العامل لإثبات عدم مخالفته لنظام العمل ولتقديمها إلى من يهمه الأمر من الجهات المختصة عند طلبها
للتحقق من صحة تواجده في مكان تقديم الخدمة
        </div>

        <!-- SINGLE CONTINUOUS TABLE -->

        <table class="permit-grid">

          <colgroup>
            <col>
            <col>
            <col>
            <col>
          </colgroup>

          <tbody>

            <!-- EMPLOYEE DETAILS -->

            <tr class="section-heading">
              <td colspan="4">بيانات العامل</td>
            </tr>

            <tr>
              <td class="label">اسم العامل</td>

              <td class="value">
                ${escapeHtml(permit.employeeName)}
              </td>

              <td class="label">المهنة</td>

              <td class="value">
                ${escapeHtml(permit.occupation)}
              </td>
            </tr>

            <tr>
              <td class="label">رقم الهوية / الإقامة</td>

              <td class="value ltr">
                ${escapeHtml(permit.iqamaNumber)}
              </td>

              <td class="label">الجنسية</td>

              <td class="value">
                ${escapeHtml(permit.nationality)}
              </td>
            </tr>

            <!-- SERVICE PROVIDER DETAILS -->

            <tr class="section-heading">
              <td colspan="4">بيانات مقدم الخدمة</td>
            </tr>

            <tr>
              <td class="label">
                المنشأة المقدمة للخدمة
              </td>

              <td class="value">
                ${escapeHtml(permit.providerName)}
              </td>

              <td class="label">
                رقم المنشأة في وزارة الموارد البشرية والتنمية الاجتماعية
              </td>

              <td class="value ltr">
                ${escapeHtml(permit.providerEstablishmentNo)}
              </td>
            </tr>

            <!-- BENEFICIARY DETAILS -->

            <tr class="section-heading">
              <td colspan="4">بيانات المستفيد من الخدمة</td>
            </tr>

            <tr>
              <td class="label">
                المنشأة المستفيدة من الخدمة
              </td>

              <td class="value">
                ${escapeHtml(permit.beneficiaryName)}
              </td>

              <td class="label">
                رقم المنشأة في وزارة الموارد البشرية والتنمية الاجتماعية
              </td>

              <td class="value ltr">
                ${escapeHtml(permit.beneficiaryEstablishmentNo)}
              </td>
            </tr>

            <!-- PERMIT DETAILS -->

            <tr class="section-heading">
              <td colspan="4">بيانات التصريح</td>
            </tr>

            <!-- Contract description -->

            <tr>
              <td class="label">نبذة عن التعاقد</td>

              <td class="value description" colspan="3">
                ${escapeHtml(permit.contractSummary || '—')}
              </td>
            </tr>

            <!-- Start and expiry dates -->

            <tr>
              <td class="label">تاريخ بداية التصريح</td>

              <td class="value ltr">
                ${formatDate(permit.startDate)}
              </td>

              <td class="label">تاريخ نهاية التصريح</td>

              <td class="value ltr">
                ${formatDate(permit.expiryDate)}
              </td>
            </tr>

            <!-- Work locations -->

            <tr>
              <td class="label">مواقع العمل</td>

              <td class="value description" colspan="3">
                ${escapeHtml(permit.workLocations || '—')}
              </td>
            </tr>

          </tbody>
        </table>

        <!-- ADDITIONAL WORKPASS INFORMATION -->

        

        <!-- DECLARATIONS -->

        <section class="declarations-section">

          <h2 class="declarations-heading">إقرارات</h2>

          <p class="declarations-intro">

          أقر أنا المنشأة المقدمة للخدمة والموضحة بياناتي أعلاه وأتعهد بـ:


          </p>

          <ul class="declarations-list">

            <li>
             إن العامل حامل هذا التصريح بحمله له يقر ويتعهد بأن البيانات المدونة فيه صحيحة على مسؤوليته الشخصية، وأنه يعمل لدى المنشأة
ولحسابها، بموجب رخصة إقامة سارية المفعول. وأتحمل أي تبعات قانونية أو غرامات تترتب على خلاف المذكور أعلاه.

            </li>

            <li>
              الالتزام والتقيد بأنظمة العمل والعمال وأي أنظمة و لوائح وقرارات أخرى ذات علاقة.

            </li>

            <li>
              أن الموقع الإلكتروني الخاص بأجير أو القائمين عليه عبارة عن وسيط إلكتروني ما بين الباحثين عن العمل وأصحاب الأعمال فقط وبدون
أي التزام قانوني أو غيره على القائمين على موقع أجير.

            </li>

            <li>
              ً أي تعديل أو كشط في هذا التصريح يجعله لاغيا.
            </li>

          </ul>

        </section>

        <!-- FOOTER -->

        <footer class="footer">

            <section>
           للتحقق من صحة هذا التصريح وسريان مفعوله بإمكانك زيارة موقع أجير (https://ajeerhr.com)
            </section>
         

         * خدمة معتمدة من وزارة الموارد البشرية والتنمية الإجتماعية *


        </footer>

      </main>

    </body>
    </html>
  `;

  const browser = await puppeteer.launch({
    headless: true,
  });

  try {
    const page = await browser.newPage();

    await page.setContent(html, {
      waitUntil: 'load',
    });

    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdf = await page.pdf({
      format: 'Letter',
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: '8mm',
        right: '8mm',
        bottom: '8mm',
        left: '8mm',
      },
    });

    return Buffer.from(pdf);

  } finally {
    await browser.close();
  }
}
