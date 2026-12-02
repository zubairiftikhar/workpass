import { useEffect, useState, type ReactNode } from 'react';
import axios from 'axios';
import api from '../lib/api';
import './PublicPermitVerification.css';

interface PublicPermit {
  permitNumber: string;
  startDate: string | null;
  expiryDate: string | null;
  statusCode: 'not_started' | 'active' | 'expired';
  statusLabel: string;
  employeeName: string;
  iqamaNumber: string;
  nationality: string;
  occupation: string;
  beneficiaryName: string;
  beneficiaryEstablishmentNo: string;
  providerName: string;
  providerEstablishmentNo: string;
}

interface ApiResponse {
  success: boolean;
  permit?: PublicPermit;
  message?: string;
}

interface Props {
  token: string;
}

type Language = 'ar' | 'en';

const translations = {
  ar: {
    pageTitle: 'تصريح أُجْيرِ لحُلول الموارد البشرية',
    subtitle: '',
    permitInfo: 'معلومات التصريح',
    employee: 'اسم الموظف:',
    status: 'حالة التصريح:',
    active: 'ساري',
    expired: 'منتهي',
    notStarted: 'لم يبدأ بعد',
    start: 'تاريخ بداية التصريح:',
    expiry: 'تاريخ انتهاء التصريح:',
    permitNumber: 'رقم التصريح:',
    idNumber: 'رقم الهوية:',
    occupation: 'المهنة:',
    nationality: 'الجنسية:',
    beneficiary: 'المنشأة المستفيدة',
    provider: 'المنشأة المقدمة للخدمة',
    establishmentName: 'اسم المنشأة:',
    establishmentNumber: 'رقم المنشأة:',
    copy: 'نسخ رابط الصفحة',
    copied: 'تم نسخ رابط الصفحة',
    loading: 'جارٍ تحميل معلومات التصريح...',
    errorTitle: 'تعذر التحقق من التصريح',
    footer: 'https://ajeerhr.com',
    switchLanguage: 'English',
  },
  en: {
    pageTitle: 'WorkPass Permit Verification',
    subtitle: 'Private record verification',
    permitInfo: 'Permit information',
    employee: "Employee's name:",
    status: 'Permit status:',
    active: 'Active',
    expired: 'Expired',
    notStarted: 'Not started',
    start: 'Declaration start date:',
    expiry: 'Permit expiry date:',
    permitNumber: 'Permit number:',
    idNumber: 'ID number:',
    occupation: 'Occupation:',
    nationality: 'Nationality:',
    beneficiary: 'Beneficiary establishment',
    provider: 'The facility providing the service',
    establishmentName: 'Name of the establishment:',
    establishmentNumber: 'Establishment number:',
    copy: 'Copy the page link',
    copied: 'Page link copied',
    loading: 'Loading permit information...',
    errorTitle: 'Unable to verify permit',
    footer: '© هـ ١٤٤٦ / أُجْرِ لحُلول الموارد البشرية',
    switchLanguage: 'العربية',
  },
} as const;

function Field({
  label,
  value,
  direction = 'auto',
}: {
  label: string;
  value: string | null | undefined;
  direction?: 'auto' | 'ltr';
}) {
  return (
    <div className="wpv-field">
      <div className="wpv-field-label">{label}</div>
      <div
        className={`wpv-field-value${direction === 'ltr' ? ' wpv-ltr' : ''}`}
        dir={direction === 'ltr' ? 'ltr' : 'auto'}
      >
        {value?.trim() || '—'}
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="wpv-card">
      <h2 className="wpv-section-title">{title}</h2>
      <div className="wpv-section-fields">{children}</div>
    </section>
  );
}

export default function PublicPermitVerification({ token }: Props) {
  const [permit, setPermit] = useState<PublicPermit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [language, setLanguage] = useState<Language>('ar');

  const t = translations[language];
  const isArabic = language === 'ar';

  useEffect(() => {
    const controller = new AbortController();

    async function loadPermit() {
      try {
        setLoading(true);
        setError('');

        const response = await api.get<ApiResponse>(
          `/public/permits/${encodeURIComponent(token)}/data`,
          { signal: controller.signal },
        );

        if (!response.data.success || !response.data.permit) {
          throw new Error(response.data.message || 'Permit not found.');
        }

        setPermit(response.data.permit);
      } catch (err) {
        if (axios.isCancel(err) || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }

        if (axios.isAxiosError<ApiResponse>(err)) {
          setError(
            err.response?.data?.message ||
            (language === 'ar'
              ? 'تعذر تحميل معلومات التصريح حالياً.'
              : 'Unable to load permit information right now.'),
          );
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load permit information.',
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadPermit();
    return () => controller.abort();
  }, [token]);

  async function copyPageLink() {
    const url = window.location.href;

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      const input = document.createElement('textarea');
      input.value = url;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      setCopied(document.execCommand('copy'));
      input.remove();
    }

    window.setTimeout(() => setCopied(false), 2200);
  }

  const displayStatus = () => {
    if (!permit) return '';
    if (language === 'ar') {
      if (permit.statusCode === 'active') return t.active;
      if (permit.statusCode === 'expired') return t.expired;
      return t.notStarted;
    }
    if (permit.statusCode === 'active') return t.active;
    if (permit.statusCode === 'expired') return t.expired;
    return t.notStarted;
  };

  if (loading) {
    return (
      <main className="wpv-page" dir={isArabic ? 'rtl' : 'ltr'}>
        <div className="wpv-state-card">{t.loading}</div>
      </main>
    );
  }

  if (error || !permit) {
    return (
      <main className="wpv-page" dir={isArabic ? 'rtl' : 'ltr'}>
        <div className="wpv-state-card wpv-error">
          <h1>{t.errorTitle}</h1>
          <p>{error || 'Permit not found or invalid verification link.'}</p>
        </div>
      </main>
    );
  }

  const statusClass =
    permit.statusCode === 'active'
      ? 'wpv-status-active'
      : permit.statusCode === 'expired'
        ? 'wpv-status-expired'
        : 'wpv-status-pending';

  return (
    <main
      className={`wpv-page${isArabic ? ' wpv-arabic' : ' wpv-english'}`}
      dir={isArabic ? 'rtl' : 'ltr'}
      lang={language}
    >
      <div className="wpv-shell">
        <header className="wpv-hero">
          <div className="wpv-brand">WorkPass</div>
          <h1>{t.pageTitle}</h1>
          <p>{t.subtitle}</p>
        </header>

        <Section title={t.permitInfo}>
          <Field label={t.employee} value={permit.employeeName} />
          <div className="wpv-field">
            <div className="wpv-field-label">{t.status}</div>
            <div className="wpv-field-value">
              <span className={`wpv-status ${statusClass}`}>{displayStatus()}</span>
            </div>
          </div>
          <Field label={t.start} value={permit.startDate} direction="ltr" />
          <Field label={t.expiry} value={permit.expiryDate} direction="ltr" />
          <Field label={t.permitNumber} value={permit.permitNumber} direction="ltr" />
          <Field label={t.idNumber} value={permit.iqamaNumber} direction="ltr" />
          <Field label={t.occupation} value={permit.occupation} />
          <Field label={t.nationality} value={permit.nationality} />
        </Section>

        <Section title={t.beneficiary}>
          <Field label={t.establishmentName} value={permit.beneficiaryName} />
          <Field
            label={t.establishmentNumber}
            value={permit.beneficiaryEstablishmentNo}
            direction="ltr"
          />
        </Section>

        <Section title={t.provider}>
          <Field label={t.establishmentName} value={permit.providerName} />
          <Field
            label={t.establishmentNumber}
            value={permit.providerEstablishmentNo}
            direction="ltr"
          />
        </Section>

        <button className="wpv-copy-button" type="button" onClick={() => void copyPageLink()}>
          {copied ? t.copied : t.copy}
          <span className="wpv-copy-icon" aria-hidden="true">↗</span>
        </button>

        <footer className="wpv-footer">
          {/* <div className="wpv-footer-brand">ajeerhr</div> */}
          <img
            className="wpv-footer-top-image"
            src="/images/logo-ajeer.png"
            alt=""
            aria-hidden="true"
          />

          <ul className="wpv-footer-links" dir="rtl" aria-label="معلومات الموقع">
            <li>سياسات الخصوصية</li>
            <li>الشروط والأحكام</li>
          </ul>

          {/* KEEP YOUR EXISTING ENGLISH LANGUAGE SELECTOR HERE, UNCHANGED */}

          <p>© هـ ١٤٤٦ / أُجْرِ لحُلول الموارد البشرية</p>
          <button
            className="wpv-language-button"
            type="button"
            onClick={() => setLanguage((current) => current === 'ar' ? 'en' : 'ar')}
          >
            {t.switchLanguage} <span aria-hidden="true">◎</span>
          </button>
          
          <img
            className="wpv-footer-bottom-image"
            src="/images/ministry-logo.png"
            alt=""
            aria-hidden="true"
          />

        </footer>
      </div>
    </main>
  );
}
