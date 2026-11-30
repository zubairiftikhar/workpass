
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  UserRound,
  Building2,
  CalendarDays,
  FilePlus2,
  LoaderCircle,
  CheckCircle2,
  Download,
  AlertCircle,
} from 'lucide-react';
import axios from 'axios';
import api from '../lib/api';

interface FormData {
  iqamaNumber: string;
  employeeName: string;
  nationality: string;
  occupation: string;
  providerName: string;
  providerEstablishmentNo: string;
  beneficiaryName: string;
  beneficiaryEstablishmentNo: string;
  issueDate: string;
  startDate: string;
  expiryDate: string;
}

const initialForm: FormData = {
  iqamaNumber: '',
  employeeName: '',
  nationality: '',
  occupation: '',
  providerName: '',
  providerEstablishmentNo: '',
  beneficiaryName: '',
  beneficiaryEstablishmentNo: '',
  issueDate: new Date().toLocaleDateString('en-CA'),
  startDate: '',
  expiryDate: '',
};

interface CreatedPermit {
  id: number;
  permitNumber: string;
}

export default function RegisterPermit() {
  const [form, setForm] = useState<FormData>(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdPermit, setCreatedPermit] = useState<CreatedPermit | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  function updateField(field: keyof FormData, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setCreatedPermit(null);

    if (form.expiryDate < form.startDate) {
      setError('Expiry date cannot be before the start date.');
      return;
    }

    setLoading(true);

    try {
      const response = await api.post('/permits', {
        employee: {
          iqamaNumber: form.iqamaNumber.trim(),
          name: form.employeeName.trim(),
          nationality: form.nationality.trim(),
          occupation: form.occupation.trim(),
        },
        provider: {
          name: form.providerName.trim(),
          establishmentNo: form.providerEstablishmentNo.trim(),
        },
        beneficiary: {
          name: form.beneficiaryName.trim(),
          establishmentNo: form.beneficiaryEstablishmentNo.trim(),
        },
        issueDate: form.issueDate,
        startDate: form.startDate,
        expiryDate: form.expiryDate,
      });

      setCreatedPermit({
        id: response.data.permit.id,
        permitNumber: response.data.permit.permitNumber,
      });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message || 'Unable to register permit.'
        );
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function downloadPdf() {
    if (!createdPermit) return;

    setPdfLoading(true);
    setError('');

    try {
      const response = await api.get(
        `/permits/${createdPermit.id}/pdf`,
        { responseType: 'blob' }
      );

      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: 'application/pdf' })
      );

      const link = document.createElement('a');
      link.href = url;
      link.download = `${createdPermit.permitNumber}.pdf`;
      link.click();

      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch {
      setError('Permit was created, but PDF download failed. You can find it in Search Permits.');
    } finally {
      setPdfLoading(false);
    }
  }

  function resetForm() {
    setForm(initialForm);
    setCreatedPermit(null);
    setError('');
  }

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <Link to="/" className="dashboard-logo">
          <FilePlus2 size={28} />
          <span>WorkPass</span>
        </Link>

        <Link to="/" className="logout-button">
          <ArrowLeft size={17} />
          Dashboard
        </Link>
      </header>

      <main className="dashboard-content register-content">
        <span className="eyebrow">PERMIT MANAGEMENT</span>
        <h1>Register New Permit</h1>
        <p className="dashboard-description">
          Enter the employee and organization details to create a new permit.
        </p>

        {createdPermit ? (
          <section className="registration-success">
            <CheckCircle2 size={45} />
            <h2>Permit registered successfully!</h2>
            <p>Your new permit has been saved.</p>

            <div className="created-reference">
              <span>PERMIT REFERENCE</span>
              <strong>{createdPermit.permitNumber}</strong>
            </div>

            <button
              className="primary-button"
              onClick={downloadPdf}
              disabled={pdfLoading}
            >
              {pdfLoading
                ? <LoaderCircle className="spin" size={18} />
                : <Download size={18} />}
              Download Permit PDF
            </button>

            <div className="success-links">
              <Link to="/search">Search permits</Link>
              <button onClick={resetForm}>Register another permit</button>
            </div>
          </section>
        ) : (
          <form className="register-form" onSubmit={handleSubmit}>
            <section className="form-section">
              <div className="form-section-heading">
                <UserRound size={21} />
                <div>
                  <h2>Employee Information</h2>
                  <p>Enter the employee's personal and identification details.</p>
                </div>
              </div>

              <div className="form-grid">
                <FormField
                  label="Iqama Number"
                  value={form.iqamaNumber}
                  onChange={(v) => updateField('iqamaNumber', v)}
                  placeholder="Enter Iqama number"
                  required
                  dir="ltr"
                />

                <FormField
                  label="Employee Name"
                  value={form.employeeName}
                  onChange={(v) => updateField('employeeName', v)}
                  placeholder="Enter employee name"
                  required
                />

                <FormField
                  label="Nationality"
                  value={form.nationality}
                  onChange={(v) => updateField('nationality', v)}
                  placeholder="Enter nationality"
                  required
                />

                <FormField
                  label="Occupation / المهنة"
                  value={form.occupation}
                  onChange={(v) => updateField('occupation', v)}
                  placeholder="أدخل المهنة"
                  required
                  dir="rtl"
                />
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-heading">
                <Building2 size={21} />
                <div>
                  <h2>Service Provider</h2>
                  <p>Organization providing the service.</p>
                </div>
              </div>

              <div className="form-grid">
                <FormField
                  label="Provider Organization Name"
                  value={form.providerName}
                  onChange={(v) => updateField('providerName', v)}
                  placeholder="Enter organization name"
                  required
                />

                <FormField
                  label="Provider Establishment Number"
                  value={form.providerEstablishmentNo}
                  onChange={(v) => updateField('providerEstablishmentNo', v)}
                  placeholder="Enter establishment number"
                  required
                  dir="ltr"
                />
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-heading">
                <Building2 size={21} />
                <div>
                  <h2>Beneficiary Organization</h2>
                  <p>Organization receiving the service.</p>
                </div>
              </div>

              <div className="form-grid">
                <FormField
                  label="Beneficiary Organization Name"
                  value={form.beneficiaryName}
                  onChange={(v) => updateField('beneficiaryName', v)}
                  placeholder="Enter organization name"
                  required
                />

                <FormField
                  label="Beneficiary Establishment Number"
                  value={form.beneficiaryEstablishmentNo}
                  onChange={(v) => updateField('beneficiaryEstablishmentNo', v)}
                  placeholder="Enter establishment number"
                  required
                  dir="ltr"
                />
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-heading">
                <CalendarDays size={21} />
                <div>
                  <h2>Permit Validity</h2>
                  <p>Set the permit issue, start and expiry dates.</p>
                </div>
              </div>

              <div className="form-grid">
                <FormField
                  label="Issue Date"
                  type="date"
                  value={form.issueDate}
                  onChange={(v) => updateField('issueDate', v)}
                  required
                />

                <FormField
                  label="Start Date"
                  type="date"
                  value={form.startDate}
                  onChange={(v) => updateField('startDate', v)}
                  required
                />

                <FormField
                  label="Expiry Date"
                  type="date"
                  value={form.expiryDate}
                  onChange={(v) => updateField('expiryDate', v)}
                  required
                />
              </div>
            </section>

            {error && (
              <div className="permit-alert">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            <div className="register-actions">
              <Link to="/" className="secondary-button">
                Cancel
              </Link>

              <button
                type="submit"
                className="primary-button"
                disabled={loading}
              >
                {loading
                  ? <LoaderCircle className="spin" size={18} />
                  : <FilePlus2 size={18} />}
                {loading ? 'Creating permit...' : 'Register Permit'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

function FormField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  required = false,
  dir,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  dir?: 'ltr' | 'rtl';
}) {
  return (
    <label className="form-field">
      <span>{label}{required && <b> *</b>}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        dir={dir}
      />
    </label>
  );
}
