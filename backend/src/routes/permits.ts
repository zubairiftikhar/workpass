
import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { randomUUID } from 'crypto';
import { generatePermitPdf } from '../services/permit-pdf.js';

export function createPermitRoutes(pool: Pool) {
  const router = Router();

  const requireAdmin: RequestHandler = (req, res, next) => {
    if (!req.session.userId) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    next();
  };

  router.use(requireAdmin);

  // Register a new permit
  router.post('/', async (req, res) => {
    const {
      employee,
      provider,
      beneficiary,
      issueDate,
      startDate,
      expiryDate,
    } = req.body;

    if (
      !employee?.iqamaNumber ||
      !employee?.name ||
      !employee?.nationality ||
      !employee?.occupation ||
      !provider?.name ||
      !provider?.establishmentNo ||
      !beneficiary?.name ||
      !beneficiary?.establishmentNo ||
      !issueDate ||
      !startDate ||
      !expiryDate
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required permit details',
      });
    }

    const dates = [issueDate, startDate, expiryDate].map(
      (value) => new Date(value)
    );

    if (dates.some((date) => Number.isNaN(date.getTime()))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid permit date',
      });
    }

    const [issueDateValue, startDateValue, expiryDateValue] = dates;

    if (expiryDateValue! < startDateValue!) {
    return res.status(400).json({
        success: false,
        message: 'Expiry date cannot be before start date',
    });
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(`
        CREATE SEQUENCE IF NOT EXISTS workpass_permit_seq START 1
      `);

      const sequence = await client.query(
        `SELECT nextval('workpass_permit_seq') AS value`
      );

      const permitNumber =
        'TW' + String(sequence.rows[0].value).padStart(7, '0');

      const employeeResult = await client.query(
        `INSERT INTO "Employee"
          ("iqamaNumber", name, nationality, occupation, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, NOW(), NOW())
         ON CONFLICT ("iqamaNumber")
         DO UPDATE SET
           name = EXCLUDED.name,
           nationality = EXCLUDED.nationality,
           occupation = EXCLUDED.occupation,
           "updatedAt" = NOW()
         RETURNING id`,
        [
          String(employee.iqamaNumber).trim(),
          employee.name.trim(),
          employee.nationality.trim(),
          employee.occupation.trim(),
        ]
      );

      const employeeId = employeeResult.rows[0].id;

      async function getOrganizationId(
        organization: { name: string; establishmentNo: string },
        type: string
      ) {
        const existing = await client.query(
          `SELECT id FROM "Organization"
           WHERE "establishmentNo" = $1 AND type = $2
           LIMIT 1`,
          [organization.establishmentNo.trim(), type]
        );

        if (existing.rows.length) {
          await client.query(
            `UPDATE "Organization" SET name = $1 WHERE id = $2`,
            [organization.name.trim(), existing.rows[0].id]
          );

          return existing.rows[0].id;
        }

        const created = await client.query(
          `INSERT INTO "Organization"
            (name, "establishmentNo", type, "createdAt")
           VALUES ($1, $2, $3, NOW())
           RETURNING id`,
          [
            organization.name.trim(),
            organization.establishmentNo.trim(),
            type,
          ]
        );

        return created.rows[0].id;
      }

      const providerId = await getOrganizationId(provider, 'PROVIDER');
      const beneficiaryId = await getOrganizationId(
        beneficiary,
        'BENEFICIARY'
      );

      const qrToken = randomUUID();

      const permitResult = await client.query(
        `INSERT INTO "Permit"
          ("permitNumber", "employeeId",
           "providerOrganizationId", "beneficiaryOrganizationId",
           "issueDate", "startDate", "expiryDate",
           "qrToken", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
         RETURNING *`,
        [
          permitNumber,
          employeeId,
          providerId,
          beneficiaryId,
          dates[0],
          dates[1],
          dates[2],
          qrToken,
        ]
      );

      await client.query('COMMIT');

      return res.status(201).json({
        success: true,
        message: 'Permit created successfully',
        permit: permitResult.rows[0],
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Permit creation error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to create permit',
      });
    } finally {
      client.release();
    }
  });

  // Search permits by Iqama number
  router.get('/search', async (req, res) => {
    const iqama = String(req.query.iqama || '').trim();

    if (!iqama) {
      return res.status(400).json({
        success: false,
        message: 'Iqama number is required',
      });
    }

    try {
      const result = await pool.query(
        `SELECT
           p.id, p."permitNumber", p."issueDate",
           p."startDate", p."expiryDate",
           e."iqamaNumber", e.name AS "employeeName",
           e.nationality, e.occupation,
           pr.name AS "providerName",
           be.name AS "beneficiaryName"
         FROM "Permit" p
         JOIN "Employee" e ON e.id = p."employeeId"
         JOIN "Organization" pr ON pr.id = p."providerOrganizationId"
         JOIN "Organization" be ON be.id = p."beneficiaryOrganizationId"
         WHERE e."iqamaNumber" = $1
         ORDER BY p."createdAt" DESC`,
        [iqama]
      );

      return res.json({
        success: true,
        count: result.rows.length,
        permits: result.rows,
      });
    } catch (error) {
      console.error('Permit search error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to search permits',
      });
    }
  });

  // Get one permit
  router.get('/:id', async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT
           p.*,
           e."iqamaNumber", e.name AS "employeeName",
           e.nationality, e.occupation,
           pr.name AS "providerName",
           pr."establishmentNo" AS "providerEstablishmentNo",
           be.name AS "beneficiaryName",
           be."establishmentNo" AS "beneficiaryEstablishmentNo"
         FROM "Permit" p
         JOIN "Employee" e ON e.id = p."employeeId"
         JOIN "Organization" pr ON pr.id = p."providerOrganizationId"
         JOIN "Organization" be ON be.id = p."beneficiaryOrganizationId"
         WHERE p.id = $1`,
        [req.params.id]
      );

      if (!result.rows.length) {
        return res.status(404).json({
          success: false,
          message: 'Permit not found',
        });
      }

      return res.json({
        success: true,
        permit: result.rows[0],
      });
    } catch (error) {
      console.error('Permit lookup error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve permit',
      });
    }
  });


  // Generate and download permit PDF
router.get('/:id/pdf', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         p."permitNumber", p."issueDate", p."startDate",
         p."expiryDate", p."qrToken",
         e."iqamaNumber", e.name AS "employeeName",
         e.nationality, e.occupation,
         pr.name AS "providerName",
         pr."establishmentNo" AS "providerEstablishmentNo",
         be.name AS "beneficiaryName",
         be."establishmentNo" AS "beneficiaryEstablishmentNo"
       FROM "Permit" p
       JOIN "Employee" e ON e.id = p."employeeId"
       JOIN "Organization" pr ON pr.id = p."providerOrganizationId"
       JOIN "Organization" be ON be.id = p."beneficiaryOrganizationId"
       WHERE p.id = $1`,
      [req.params.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Permit not found',
      });
    }

    const pdf = await generatePermitPdf(result.rows[0]);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.rows[0].permitNumber}.pdf"`
    );

    return res.send(pdf);
  } catch (error) {
    console.error('PDF generation error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to generate permit PDF',
    });
  }
});

  return router;
}
