
import { useState, type FormEvent } from 'react';
import {
  Search, FileText, Download, Eye, ArrowLeft,
  LoaderCircle, AlertCircle
} from 'lucide-react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import api from '../lib/api';

interface Permit {
  id: number;
  permitNumber: string;
  issueDate: string;
  startDate: string;
  expiryDate: string;
  iqamaNumber: string;
  employeeName: string;
  nationality: string;
  occupation: string;
  providerName: string;
  beneficiaryName: string;
}

export default function SearchPermits() {
  const [iqama, setIqama] = useState('');
  const [permits, setPermits] = useState<Permit[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pdfLoading, setPdfLoading] = useState<number | null>(null);

  async function searchPermits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!iqama.trim()) {
      setError('Please enter an Iqama number.');
      return;
    }

    setLoading(true);
    setError('');
    setSearched(false);
    setPermits([]);

    try {
      const response = await api.get('/permits/search', {
        params: { iqama: iqama.trim() },
      });

      setPermits(response.data.permits);
      setSearched(true);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || 'Unable to search permits.');
      } else {
        setError('Something went wrong.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function openPdf(permit: Permit, download: boolean) {
    setPdfLoading(permit.id);

    try {
      const response = await api.get(`/permits/${permit.id}/pdf`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], {
        type: 'application/pdf',
      });

      const url = window.URL.createObjectURL(blob);

      if (download) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `${permit.permitNumber}.pdf`;
        link.click();
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }

      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch {
      setError('Unable to open the permit PDF. Please try again.');
    } finally {
      setPdfLoading(null);
    }
  }

  function getStatus(permit: Permit) {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Riyadh',
    }).format(new Date());

    const start = new Date(permit.startDate).toISOString().slice(0, 10);
    const expiry = new Date(permit.expiryDate).toISOString().slice(0, 10);

    if (today < start) return { text: 'Not yet valid', className: 'pending' };
    if (today > expiry) return { text: 'Expired', className: 'expired' };

    return { text: 'Valid', className: 'valid' };
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <Link to="/" className="dashboard-logo">
          <FileText size={28} />
          <span>WorkPass</span>
        </Link>
        <Link to="/" className="logout-button">
          <ArrowLeft size={17} /> Dashboard
        </Link>
      </header>

      <main className="dashboard-content">
        <span className="eyebrow">PERMIT MANAGEMENT</span>
        <h1>Search Permits</h1>
        <p className="dashboard-description">
          Find registered permits using the employee's Iqama number.
        </p>

        <form className="permit-search-form" onSubmit={searchPermits}>
          <div className="search-field">
            <Search size={20} />
            <input
              value={iqama}
              onChange={(e) => setIqama(e.target.value)}
              placeholder="Enter Iqama number"
              aria-label="Iqama number"
            />
          </div>

          <button type="submit" className="primary-button" disabled={loading}>
            {loading ? <LoaderCircle className="spin" size={18} /> : <Search size={18} />}
            Search
          </button>
        </form>

        {error && (
          <div className="permit-alert">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        {searched && (
          <div className="search-results">
            <div className="results-heading">
              <h2>Search Results</h2>
              <span>{permits.length} permit(s) found</span>
            </div>

            {permits.length === 0 ? (
              <div className="empty-results">
                <FileText size={35} />
                <h3>No permits found</h3>
                <p>No permit is registered with this Iqama number.</p>
              </div>
            ) : (
              permits.map((permit) => {
                const status = getStatus(permit);

                return (
                  <article className="permit-result-card" key={permit.id}>
                    <div className="permit-result-top">
                      <div>
                        <span className="result-label">PERMIT REFERENCE</span>
                        <h3>{permit.permitNumber}</h3>
                      </div>
                      <span className={`permit-status ${status.className}`}>
                        {status.text}
                      </span>
                    </div>

                    <div className="permit-details-grid">
                      <div>
                        <span>Employee name</span>
                        <strong>{permit.employeeName}</strong>
                      </div>
                      <div>
                        <span>Iqama number</span>
                        <strong>{permit.iqamaNumber}</strong>
                      </div>
                      <div>
                        <span>Nationality</span>
                        <strong>{permit.nationality}</strong>
                      </div>
                      <div>
                        <span>Occupation</span>
                        <strong>{permit.occupation}</strong>
                      </div>
                      <div>
                        <span>Service provider</span>
                        <strong>{permit.providerName}</strong>
                      </div>
                      <div>
                        <span>Beneficiary</span>
                        <strong>{permit.beneficiaryName}</strong>
                      </div>
                      <div>
                        <span>Issue date</span>
                        <strong>{formatDate(permit.issueDate)}</strong>
                      </div>
                      <div>
                        <span>Expiry date</span>
                        <strong>{formatDate(permit.expiryDate)}</strong>
                      </div>
                    </div>

                    <div className="permit-actions">
                      <button
                        className="secondary-button"
                        onClick={() => openPdf(permit, false)}
                        disabled={pdfLoading === permit.id}
                      >
                        <Eye size={17} /> View PDF
                      </button>

                      <button
                        className="primary-button"
                        onClick={() => openPdf(permit, true)}
                        disabled={pdfLoading === permit.id}
                      >
                        <Download size={17} /> Download PDF
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
