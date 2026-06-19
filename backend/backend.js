const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

// DB Connection Config
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/uday_beverages'
});

// Helper for Standardized Error Payloads
const sendError = (res, message, code = 400) => {
  return res.status(code).json({ success: false, message, code });
};

// Input Validation Helper
const validateDistributorInput = (data) => {
  const { territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions } = data;
  if (!territory_coverage || typeof territory_coverage !== 'string' || territory_coverage.trim() === '') {
    return 'Territory coverage is required and must be a valid string.';
  }
  if (monthly_off_take === undefined || isNaN(monthly_off_take) || parseInt(monthly_off_take) < 0) {
    return 'Monthly off-take must be a non-negative integer.';
  }
  if (returns === undefined || isNaN(returns) || parseInt(returns) < 0) {
    return 'Returns must be a non-negative integer.';
  }
  if (outstanding_dues === undefined || isNaN(outstanding_dues) || parseFloat(outstanding_dues) < 0) {
    return 'Outstanding dues must be a non-negative numeric value.';
  }
  if (new_outlet_additions === undefined || isNaN(new_outlet_additions) || parseInt(new_outlet_additions) < 0) {
    return 'New outlet additions must be a non-negative integer.';
  }
  return null;
};

// --- API ROUTES ---

// 1. POST: Create Distributor Entry & Write Audit
app.post('/api/distributor_performance_coverage', async (req, res) => {
  const client = await pool.connect();
  try {
    const validationError = validateDistributorInput(req.body);
    if (validationError) return sendError(res, validationError, 400);

    const { territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions, status = 'Active' } = req.body;

    await client.query('BEGIN');
    
    const insertQuery = `
      INSERT INTO distributor_performance_coverage (territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions, status)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;
    `;
    const distributorResult = await client.query(insertQuery, [territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions, status]);
    const newDistributor = distributorResult.rows[0];

    const auditQuery = `
      INSERT INTO audit_logs (distributor_id, action_taken, status)
      VALUES ($1, $2, $3);
    `;
    await client.query(auditQuery, [newDistributor.id, 'Initial Distributor Record Created Manually', newDistributor.status]);

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: newDistributor });
  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err.message, 500);
  } finally {
    client.release();
  }
});

// 2. GET: Paginated, Filtered, and Searchable List
app.get('/api/distributor_performance_coverage', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const { status, search } = req.query;

    let queryParts = [];
    let queryParams = [];
    let paramCounter = 1;

    if (status) {
      queryParts.push(`status = $${paramCounter}`);
      queryParams.push(status);
      paramCounter++;
    }

    if (search) {
      queryParts.push(`territory_coverage ILIKE $${paramCounter}`);
      queryParams.push(`%${search}%`);
      paramCounter++;
    }

    const whereClause = queryParts.length > 0 ? `WHERE ${queryParts.join(' AND ')}` : '';

    // Count Query for Pagination Metadata
    const countQuery = `SELECT COUNT(*) FROM distributor_performance_coverage ${whereClause};`;
    const totalCountResult = await pool.query(countQuery, queryParams);
    const totalRecords = parseInt(totalCountResult.rows[0].count);

    // Data Fetch Query
    const dataQuery = `
      SELECT * FROM distributor_performance_coverage 
      ${whereClause} 
      ORDER BY created_at DESC 
      LIMIT $${paramCounter} OFFSET $${paramCounter + 1};
    `;
    queryParams.push(limit, offset);
    
    const dataResult = await pool.query(dataQuery, queryParams);

    res.json({
      success: true,
      pagination: {
        total_records: totalRecords,
        current_page: page,
        total_pages: Math.ceil(totalRecords / limit),
        limit
      },
      data: dataResult.rows
    });
  } catch (err) {
    sendError(res, err.message, 500);
  }
});

// 3. GET: Get Single Record with Joined Historical Audit History
app.get('/api/distributor_performance_coverage/:id/detail', async (req, res) => {
  try {
    const { id } = req.params;

    const distributorQuery = `SELECT * FROM distributor_performance_coverage WHERE id = $1;`;
    const distResult = await pool.query(distributorQuery, [id]);

    if (distResult.rows.length === 0) {
      return sendError(res, 'Distributor record not found.', 404);
    }

    const auditLogsQuery = `SELECT * FROM audit_logs WHERE distributor_id = $1 ORDER BY created_at DESC;`;
    const auditResult = await pool.query(auditLogsQuery, [id]);

    res.json({
      success: true,
      data: {
        ...distResult.rows[0],
        history: auditResult.rows
      }
    });
  } catch (err) {
    sendError(res, err.message, 500);
  }
});

// 4. PUT: Full Update Entry with Field Validation & Change Auditing
app.put('/api/distributor_performance_coverage/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const validationError = validateDistributorInput(req.body);
    if (validationError) return sendError(res, validationError, 400);

    const { territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions, status } = req.body;

    await client.query('BEGIN');

    const updateQuery = `
      UPDATE distributor_performance_coverage
      SET territory_coverage = $1, monthly_off_take = $2, returns = $3, outstanding_dues = $4, new_outlet_additions = $5, status = $6
      WHERE id = $7 RETURNING *;
    `;
    const result = await client.query(updateQuery, [territory_coverage, monthly_off_take, returns, outstanding_dues, new_outlet_additions, status, id]);

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return sendError(res, 'Distributor record execution target not found.', 404);
    }

    await client.query(`
      INSERT INTO audit_logs (distributor_id, action_taken, status)
      VALUES ($1, $2, $3);
    `, [id, `Full profile record modified via structural dashboard execution update`, status]);

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err.message, 500);
  } finally {
    client.release();
  }
});

// 5. PATCH: Status Transitions Engine
app.patch('/api/distributor_performance_coverage/:id/status', async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['Active', 'Completed', 'Archived'].includes(status)) {
      return sendError(res, 'Invalid state validation parameter target.', 400);
    }

    await client.query('BEGIN');

    const patchQuery = `UPDATE distributor_performance_coverage SET status = $1 WHERE id = $2 RETURNING *;`;
    const result = await client.query(patchQuery, [status, id]);

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return sendError(res, 'Distributor performance element not found.', 404);
    }

    await client.query(`
      INSERT INTO audit_logs (distributor_id, action_taken, status)
      VALUES ($1, $2, $3);
    `, [id, `Status explicitly altered transition parameters directly to ${status}`, status]);

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err.message, 500);
  } finally {
    client.release();
  }
});

// 6. GET: Metrics Reporting Engine & 30-Day Aggregates
app.get('/api/reports/summary', async (req, res) => {
  try {
    const summaryQuery = `
      SELECT 
        COUNT(*) as total_distributors,
        COUNT(CASE WHEN status = 'Active' THEN 1 END) as active_count,
        COUNT(CASE WHEN status = 'Completed' THEN 1 END) as completed_count,
        COUNT(CASE WHEN status = 'Archived' THEN 1 END) as archived_count,
        SUM(monthly_off_take) as total_off_take,
        SUM(returns) as total_returns,
        SUM(outstanding_dues) as total_dues,
        SUM(new_outlet_additions) as total_new_outlets
      FROM distributor_performance_coverage;
    `;
    const summaryResult = await pool.query(summaryQuery);

    // Generates simulated historical metric distributions across a 30-day time series tracking configuration
    const seriesData = [];
    for (let i = 30; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      
      seriesData.push({
        date: dateStr,
        offTake: Math.floor(Math.random() * 1500) + 2000,
        returns: Math.floor(Math.random() * 150) + 20,
        newOutlets: Math.floor(Math.random() * 8) + 1
      });
    }

    res.json({
      success: true,
      metrics: summaryResult.rows[0],
      timeSeries30Days: seriesData
    });
  } catch (err) {
    sendError(res, err.message, 500);
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Uday Food & Beverages Service initialized processing framework via port ${PORT}`));