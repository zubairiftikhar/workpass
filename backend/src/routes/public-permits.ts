
import { Router } from 'express';
import type { Pool } from 'pg';
import { generatePermitPdf } from '../services/permit-pdf.js';

export function createPublicPermitRoutes(pool: Pool) {
  const router = Router();

  // Public verification: no admin login required
  router.get('/:token', async (req, res) => {
    try {
      const token = String(req.params.token);

      const result = await pool.query(
        `SELECT
           p."permitNumber",
           p."issueDate",
           p."startDate",
           p."expiryDate",
           p."qrToken",

           -- Additional permit information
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

         JOIN "Employee" e
           ON e.id = p."employeeId"

         JOIN "Organization" pr
           ON pr.id = p."providerOrganizationId"

         JOIN "Organization" be
           ON be.id = p."beneficiaryOrganizationId"

         WHERE p."qrToken" = $1`,
        [token]
      );

      if (!result.rows.length) {
        return res.status(404).send(
          'Permit not found or invalid verification link.'
        );
      }

      // Both additional fields are now passed to the PDF generator.
      const pdf = await generatePermitPdf(result.rows[0]);

      res.setHeader('Content-Type', 'application/pdf');

      res.setHeader(
        'Content-Disposition',
        `inline; filename="${result.rows[0].permitNumber}.pdf"`
      );

      res.setHeader('Cache-Control', 'no-store');

      return res.send(pdf);

    } catch (error) {
      console.error('Public permit verification error:', error);

      return res.status(500).send(
        'Unable to verify this permit right now.'
      );
    }
  });

  return router;
}
