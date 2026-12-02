import { Router } from 'express';
import type { Pool } from 'pg';
import { generatePermitPdf } from '../services/permit-pdf.js';

interface PublicPermitRow {
  permitNumber: string;
  issueDate: Date | string;
  startDate: Date | string;
  expiryDate: Date | string;
  qrToken: string;
  contractSummary: string | null;
  workLocations: string | null;
  iqamaNumber: string;
  employeeName: string;
  nationality: string;
  occupation: string;
  providerName: string;
  providerEstablishmentNo: string;
  beneficiaryName: string;
  beneficiaryEstablishmentNo: string;
}

type PermitStatus = 'not_started' | 'active' | 'expired';

function dateOnly(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    const match = value.match(/^\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getPermitStatus(startDate: Date | string, expiryDate: Date | string) {
  const today = dateOnly(new Date())!;
  const start = dateOnly(startDate);
  const expiry = dateOnly(expiryDate);

  if (start && today < start) {
    return { code: 'not_started' as PermitStatus, label: 'Not started' };
  }
  if (expiry && today > expiry) {
    return { code: 'expired' as PermitStatus, label: 'Expired' };
  }
  return { code: 'active' as PermitStatus, label: 'Active' };
}

const PUBLIC_PERMIT_SELECT = `
  SELECT
    p."permitNumber",
    p."issueDate",
    p."startDate",
    p."expiryDate",
    p."qrToken",
    p."contractSummary",
    p."workLocations",
    e."iqamaNumber",
    e.name AS "employeeName",
    e.nationality,
    e.occupation,
    pr.name AS "providerName",
    pr."establishmentNo" AS "providerEstablishmentNo",
    be.name AS "beneficiaryName",
    be."establishmentNo" AS "beneficiaryEstablishmentNo"
  FROM "Permit" p
  JOIN "Employee" e ON e.id = p."employeeId"
  JOIN "Organization" pr ON pr.id = p."providerOrganizationId"
  JOIN "Organization" be ON be.id = p."beneficiaryOrganizationId"
  WHERE p."qrToken" = $1
`;

async function findPermitByToken(pool: Pool, token: string) {
  const result = await pool.query<PublicPermitRow>(PUBLIC_PERMIT_SELECT, [token]);
  return result.rows[0] ?? null;
}

function noStore(res: {
  setHeader: (name: string, value: string) => unknown;
}) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function createPublicPermitRoutes(pool: Pool) {
  const router = Router();

  // Public data endpoint consumed by the React verification page.
  router.get('/:token/data', async (req, res) => {
    try {
      const token = String(req.params.token || '').trim();
      if (!token) {
        return res.status(400).json({
          success: false,
          message: 'Verification token is required.',
        });
      }

      const permit = await findPermitByToken(pool, token);
      if (!permit) {
        return res.status(404).json({
          success: false,
          message: 'Permit not found or invalid verification link.',
        });
      }

      const status = getPermitStatus(permit.startDate, permit.expiryDate);
      noStore(res);

      return res.json({
        success: true,
        permit: {
          permitNumber: permit.permitNumber,
          issueDate: dateOnly(permit.issueDate),
          startDate: dateOnly(permit.startDate),
          expiryDate: dateOnly(permit.expiryDate),
          statusCode: status.code,
          statusLabel: status.label,
          employeeName: permit.employeeName,
          iqamaNumber: permit.iqamaNumber,
          nationality: permit.nationality,
          occupation: permit.occupation,
          beneficiaryName: permit.beneficiaryName,
          beneficiaryEstablishmentNo: permit.beneficiaryEstablishmentNo,
          providerName: permit.providerName,
          providerEstablishmentNo: permit.providerEstablishmentNo,
          contractSummary: permit.contractSummary,
          workLocations: permit.workLocations,
        },
      });
    } catch (error) {
      console.error('Public permit data error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to verify this permit right now.',
      });
    }
  });

  // PDF has its own URL; QR scanning no longer invokes the PDF renderer.
  router.get('/:token/pdf', async (req, res) => {
    try {
      const token = String(req.params.token || '').trim();
      const permit = await findPermitByToken(pool, token);

      if (!permit) {
        return res.status(404).send('Permit not found or invalid verification link.');
      }

      const pdf = await generatePermitPdf({
        ...permit,
        contractSummary: permit.contractSummary ?? '',
        workLocations: permit.workLocations ?? '',
      });
      noStore(res);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${permit.permitNumber}.pdf"`,
      );
      return res.send(pdf);
    } catch (error) {
      console.error('Public permit PDF error:', error);
      return res.status(500).send('Unable to generate this permit PDF right now.');
    }
  });

  // Backward-compatible destination for every existing QR code.
  router.get('/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token) return res.status(400).send('Verification token is required.');
    noStore(res);
    return res.redirect(302, `/verify/${encodeURIComponent(token)}`);
  });

  return router;
}
