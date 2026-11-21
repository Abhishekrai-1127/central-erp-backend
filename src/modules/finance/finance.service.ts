import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../core/database/database.service';
import {
  FinanceVoucherQueryDto,
  CreateVoucherDto,
  UpdateVoucherDto,
  CreateAccountDto,
  UpdateAccountDto,
} from './dto/finance.dto';

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(private readonly db: DatabaseService) {}

  private formatINR(amount: number | string): string {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(num);
  }

  private formatAccountRow(row: any) {
    return {
      ...row,
      balance: Number(row.balance || 0),
      formattedBalance: this.formatINR(row.balance || 0),
    };
  }

  private formatVoucherRow(row: any) {
    return {
      ...row,
      amount: Number(row.amount || 0),
      formattedAmount: this.formatINR(row.amount || 0),
    };
  }

  private async resolveLedgerAccount(client: PoolClient, accountRef: string) {
    const trimmed = String(accountRef || '').trim();
    if (!trimmed) return null;

    const dashIdx = trimmed.indexOf(' - ');
    const maybeCode = dashIdx > 0 ? trimmed.slice(0, dashIdx).trim() : trimmed;
    const maybeName = dashIdx > 0 ? trimmed.slice(dashIdx + 3).trim() : trimmed;

    const res = await client.query(
      `SELECT id, account_code, account_name, account_type
       FROM finance_accounts
       WHERE is_deleted = false
         AND (account_code = $1 OR LOWER(account_name) = LOWER($2) OR LOWER(account_name) = LOWER($3))
       LIMIT 1`,
      [maybeCode, trimmed, maybeName],
    );
    return res.rows[0] || null;
  }

  private async applyLedgerPosting(
    client: PoolClient,
    debitAccount: string,
    creditAccount: string,
    amount: number,
    direction: 1 | -1,
  ) {
    const numAmount = Number(amount) || 0;
    if (numAmount === 0) return;

    const debitAcc = await this.resolveLedgerAccount(client, debitAccount);
    if (debitAcc) {
      const isDebitNormal =
        debitAcc.account_type === 'ASSET' || debitAcc.account_type === 'EXPENSE';
      const delta = (isDebitNormal ? numAmount : -numAmount) * direction;
      await client.query(
        `UPDATE finance_accounts
         SET balance = COALESCE(balance, 0) + $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [delta, debitAcc.id],
      );
    }

    const creditAcc = await this.resolveLedgerAccount(client, creditAccount);
    if (creditAcc) {
      const isDebitNormal =
        creditAcc.account_type === 'ASSET' || creditAcc.account_type === 'EXPENSE';
      const delta = (isDebitNormal ? -numAmount : numAmount) * direction;
      await client.query(
        `UPDATE finance_accounts
         SET balance = COALESCE(balance, 0) + $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [delta, creditAcc.id],
      );
    }
  }

  /* ---------------- CHART OF ACCOUNTS ---------------- */

  async getAccounts() {
    const res = await this.db.query(
      `SELECT id, account_code as "accountCode", account_name as "accountName",
              account_type as "accountType", balance, currency
       FROM finance_accounts
       WHERE is_deleted = false
       ORDER BY account_code ASC`,
    );

    if (res.rows.length === 0) {
      this.logger.log('Initializing clean 0.00 Chart of Accounts ledgers...');
      await this.db.query(`
        INSERT INTO finance_accounts (account_code, account_name, account_type, balance)
        VALUES
          ('1010', 'Main Bank Account', 'ASSET', 0.00),
          ('1011', 'Cash in Hand (Petty Cash)', 'ASSET', 0.00),
          ('1020', 'Accounts Receivable (Debtors)', 'ASSET', 0.00),
          ('1030', 'Input Tax Credit (ITC) CGST', 'ASSET', 0.00),
          ('1031', 'Input Tax Credit (ITC) SGST', 'ASSET', 0.00),
          ('1032', 'Input Tax Credit (ITC) IGST', 'ASSET', 0.00),
          ('2010', 'Accounts Payable (Creditors)', 'LIABILITY', 0.00),
          ('2020', 'CGST Output Tax Liability', 'LIABILITY', 0.00),
          ('2021', 'SGST Output Tax Liability', 'LIABILITY', 0.00),
          ('2022', 'IGST Output Tax Liability', 'LIABILITY', 0.00),
          ('3010', 'Owner Capital & Reserves', 'EQUITY', 0.00),
          ('4010', 'Sales Revenue', 'REVENUE', 0.00),
          ('5010', 'Purchase & Raw Material Expense', 'EXPENSE', 0.00),
          ('5020', 'Operating & Indirect Expenses', 'EXPENSE', 0.00)
        ON CONFLICT DO NOTHING;
      `);

      const seeded = await this.db.query(
        `SELECT id, account_code as "accountCode", account_name as "accountName",
                account_type as "accountType", balance, currency
         FROM finance_accounts
         WHERE is_deleted = false
         ORDER BY account_code ASC`,
      );
      return seeded.rows.map((row) => this.formatAccountRow(row));
    }

    return res.rows.map((row) => this.formatAccountRow(row));
  }

  async createAccount(dto: CreateAccountDto) {
    const code = String(dto.accountCode).trim();
    const existing = await this.db.query(
      `SELECT id FROM finance_accounts WHERE account_code = $1`,
      [code],
    );
    if (existing.rows.length > 0) {
      throw new ConflictException(`Account code ${code} already exists.`);
    }

    try {
      const res = await this.db.query(
        `INSERT INTO finance_accounts (
          account_code, account_name, account_type, balance, currency
         ) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, account_code as "accountCode", account_name as "accountName",
                   account_type as "accountType", balance, currency`,
        [
          code,
          String(dto.accountName).trim(),
          dto.accountType,
          Number(dto.balance || 0),
          String(dto.currency || 'INR').trim(),
        ],
      );
      return this.formatAccountRow(res.rows[0]);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException(`Account code ${code} already exists.`);
      }
      throw err;
    }
  }

  async updateAccount(id: string, dto: UpdateAccountDto) {
    const existingRes = await this.db.query(
      `SELECT id, account_code as "accountCode", account_name as "accountName",
              account_type as "accountType", balance, currency
       FROM finance_accounts
       WHERE (id = $1 OR account_code = $1) AND is_deleted = false
       LIMIT 1`,
      [id],
    );
    if (existingRes.rows.length === 0) {
      throw new NotFoundException(`Finance account ${id} not found.`);
    }
    const existing = existingRes.rows[0];

    const res = await this.db.query(
      `UPDATE finance_accounts
       SET account_name = $1,
           account_type = $2,
           balance = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4 AND is_deleted = false
       RETURNING id, account_code as "accountCode", account_name as "accountName",
                 account_type as "accountType", balance, currency`,
      [
        dto.accountName !== undefined ? String(dto.accountName).trim() : existing.accountName,
        dto.accountType ?? existing.accountType,
        dto.balance !== undefined ? Number(dto.balance) : Number(existing.balance || 0),
        existing.id,
      ],
    );
    return this.formatAccountRow(res.rows[0]);
  }

  async deleteAccount(id: string) {
    const res = await this.db.query(
      `UPDATE finance_accounts
       SET is_deleted = true,
           updated_at = CURRENT_TIMESTAMP
       WHERE (id = $1 OR account_code = $1) AND is_deleted = false
       RETURNING id, account_code as "accountCode", account_name as "accountName"`,
      [id],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException(`Finance account ${id} not found.`);
    }
    return res.rows[0];
  }

  /* ---------------- VOUCHERS ---------------- */

  async getVouchers(query: FinanceVoucherQueryDto) {
    const { type, status, page = 1, limit = 20 } = query;
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Math.min(500, Number(limit)));
    const offset = (pageNum - 1) * limitNum;

    const conditions: string[] = ['is_deleted = false'];
    const params: any[] = [];

    if (type) {
      params.push(type);
      conditions.push(`type = $${params.length}`);
    }

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');

    const countRes = await this.db.query(
      `SELECT COUNT(*)::int as total FROM finance_vouchers WHERE ${whereClause}`,
      params,
    );
    const total = countRes.rows[0]?.total || 0;
    const totalPages = Math.ceil(total / limitNum) || 1;

    params.push(limitNum);
    const limitIdx = params.length;
    params.push(offset);
    const offsetIdx = params.length;

    const res = await this.db.query(
      `SELECT id, voucher_no as "voucherNo", type, date, amount,
              debit_account as "debitAccount", credit_account as "creditAccount",
              narration, status, created_at as "createdAt"
       FROM finance_vouchers
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params,
    );

    const formattedData = res.rows.map((row) => this.formatVoucherRow(row));

    return {
      data: formattedData,
      meta: { page: pageNum, limit: limitNum, total, totalPages },
    };
  }

  async createVoucher(dto: CreateVoucherDto) {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `INSERT INTO finance_vouchers (
          voucher_no, type, date, amount, debit_account, credit_account, narration
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, voucher_no as "voucherNo", type, date, amount,
                   debit_account as "debitAccount", credit_account as "creditAccount",
                   narration, status, created_at as "createdAt"`,
        [
          dto.voucherNo,
          dto.type,
          dto.date || new Date().toISOString().split('T')[0],
          dto.amount || 0,
          dto.debitAccount,
          dto.creditAccount,
          dto.narration || null,
        ],
      );

      await this.applyLedgerPosting(
        client,
        dto.debitAccount,
        dto.creditAccount,
        Number(dto.amount || 0),
        1,
      );

      await client.query('COMMIT');
      return this.formatVoucherRow(res.rows[0]);
    } catch (err: any) {
      await client.query('ROLLBACK');
      if (err?.code === '23505') {
        throw new ConflictException(`Voucher ${dto.voucherNo} already exists.`);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async updateVoucher(id: string, dto: UpdateVoucherDto) {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      const existingRes = await client.query(
        `SELECT id, voucher_no as "voucherNo", type, date, amount,
                debit_account as "debitAccount", credit_account as "creditAccount",
                narration, status
         FROM finance_vouchers
         WHERE (id = $1 OR voucher_no = $1) AND is_deleted = false
         LIMIT 1`,
        [id],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Finance voucher ${id} not found.`);
      }
      const existing = existingRes.rows[0];

      await this.applyLedgerPosting(
        client,
        existing.debitAccount,
        existing.creditAccount,
        Number(existing.amount || 0),
        -1,
      );

      const nextVoucherNo = dto.voucherNo ?? existing.voucherNo;
      const nextType = dto.type ?? existing.type;
      const nextDate = dto.date ?? existing.date;
      const nextAmount = dto.amount !== undefined ? Number(dto.amount) : Number(existing.amount || 0);
      const nextDebit = dto.debitAccount ?? existing.debitAccount;
      const nextCredit = dto.creditAccount ?? existing.creditAccount;
      const nextNarration = dto.narration !== undefined ? dto.narration : existing.narration;
      const nextStatus = dto.status ?? existing.status;

      const updatedRes = await client.query(
        `UPDATE finance_vouchers
         SET voucher_no = $1,
             type = $2,
             date = $3,
             amount = $4,
             debit_account = $5,
             credit_account = $6,
             narration = $7,
             status = $8
         WHERE id = $9 AND is_deleted = false
         RETURNING id, voucher_no as "voucherNo", type, date, amount,
                   debit_account as "debitAccount", credit_account as "creditAccount",
                   narration, status, created_at as "createdAt"`,
        [
          nextVoucherNo,
          nextType,
          nextDate,
          nextAmount,
          nextDebit,
          nextCredit,
          nextNarration,
          nextStatus,
          existing.id,
        ],
      );

      await this.applyLedgerPosting(client, nextDebit, nextCredit, nextAmount, 1);

      await client.query('COMMIT');
      return this.formatVoucherRow(updatedRes.rows[0]);
    } catch (err: any) {
      await client.query('ROLLBACK');
      if (err?.code === '23505') {
        throw new ConflictException(`Voucher number ${dto.voucherNo} already exists.`);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteVoucher(id: string) {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      const existingRes = await client.query(
        `SELECT id, voucher_no as "voucherNo", amount,
                debit_account as "debitAccount", credit_account as "creditAccount"
         FROM finance_vouchers
         WHERE (id = $1 OR voucher_no = $1) AND is_deleted = false
         LIMIT 1`,
        [id],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException(`Finance voucher ${id} not found.`);
      }
      const existing = existingRes.rows[0];

      await client.query(
        `UPDATE finance_vouchers SET is_deleted = true WHERE id = $1`,
        [existing.id],
      );

      await this.applyLedgerPosting(
        client,
        existing.debitAccount,
        existing.creditAccount,
        Number(existing.amount || 0),
        -1,
      );

      await client.query('COMMIT');
      return { id: existing.id, voucherNo: existing.voucherNo, deleted: true };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /* ---------------- TAX SUMMARY ---------------- */

  async getTaxSummary() {
    const salesTaxRes = await this.db.query(`
      SELECT COALESCE(SUM(subtotal), 0)::numeric as "outputTaxable",
             COALESCE(SUM(tax_total), 0)::numeric as "taxTotal",
             COALESCE(SUM(cgst_amount), 0)::numeric as "cgstOutput",
             COALESCE(SUM(sgst_amount), 0)::numeric as "sgstOutput",
             COALESCE(SUM(igst_amount), 0)::numeric as "igstOutput"
      FROM sales_documents
      WHERE is_deleted = false
        AND LOWER(type) = 'invoice'
        AND UPPER(COALESCE(status, '')) NOT IN ('DRAFT', 'CANCELLED')
    `);

    const purchaseTaxRes = await this.db.query(`
      SELECT COALESCE(SUM(numeric_amount), 0)::numeric as "inputTaxable"
      FROM purchase_records
      WHERE is_deleted = false
        AND LOWER(type) = 'purchase_bill'
        AND UPPER(COALESCE(status, '')) NOT IN ('DRAFT', 'CANCELLED')
    `);

    const salesTax = salesTaxRes.rows[0] || {};
    const purchaseTax = purchaseTaxRes.rows[0] || {};

    const outputTaxable = Number(salesTax.outputTaxable || 0);
    const salesTaxTotal = Number(salesTax.taxTotal || 0);
    let cgstOutput = Number(salesTax.cgstOutput || 0);
    let sgstOutput = Number(salesTax.sgstOutput || 0);
    const igstOutput = Number(salesTax.igstOutput || 0);

    if (cgstOutput + sgstOutput + igstOutput === 0 && salesTaxTotal > 0) {
      cgstOutput = salesTaxTotal / 2;
      sgstOutput = salesTaxTotal / 2;
    }

    const inputTaxable = Number(purchaseTax.inputTaxable || 0);
    const cgstInput = 0;
    const sgstInput = 0;
    const igstInput = 0;

    const netCgstPayable = Math.max(0, cgstOutput - cgstInput);
    const netSgstPayable = Math.max(0, sgstOutput - sgstInput);
    const netIgstPayable = Math.max(0, igstOutput - igstInput);
    const totalNetTaxPayable = netCgstPayable + netSgstPayable + netIgstPayable;

    return {
      outputTaxLiabilities: {
        outputTaxable,
        cgstOutput,
        sgstOutput,
        igstOutput,
        totalOutputTax: cgstOutput + sgstOutput + igstOutput,
        formattedTotalOutput: this.formatINR(cgstOutput + sgstOutput + igstOutput),
      },
      inputTaxCredits: {
        inputTaxable,
        cgstInput,
        sgstInput,
        igstInput,
        totalInputTaxCredit: cgstInput + sgstInput + igstInput,
        formattedTotalITC: this.formatINR(cgstInput + sgstInput + igstInput),
      },
      netTaxPayable: {
        netCgstPayable,
        netSgstPayable,
        netIgstPayable,
        totalNetTaxPayable,
        formattedNetTaxPayable: this.formatINR(totalNetTaxPayable),
      },
    };
  }
}
